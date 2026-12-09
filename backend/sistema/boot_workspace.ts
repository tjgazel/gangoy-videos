// migrar-workspace · 2.1 (D2) e 2.2 (D3) · Boot: qual banco abrir, unificação do legado e apagar a origem.
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Config } from '../nucleo/config'
import { definir_config, obter_config } from '../nucleo/banco'
import { gravar_ponteiro, ler_ponteiro } from './ponteiro_workspace'
import { CHAVE_CAMINHO } from './workspace'

const NOME_BANCO = 'gangoy.sqlite'

export interface BancoBoot {
  caminho_banco: string
  // Pasta do workspace vinda do ponteiro (ou da unificação); null = banco padrão.
  workspace: string | null
}

function normalizar(p: string): string {
  const r = path.resolve(p)
  return process.platform === 'win32' ? r.toLowerCase() : r
}

function mesmo_caminho(a: string, b: string): boolean {
  return normalizar(a) === normalizar(b)
}

function eh_raiz_de_drive(p: string): boolean {
  const r = path.resolve(p)
  return path.parse(r).root === r
}

function pasta_existe(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

// AAAAMMDD-HHMMSS na hora local.
function carimbo(agora = new Date()): string {
  const d = (n: number) => String(n).padStart(2, '0')
  return (
    `${agora.getFullYear()}${d(agora.getMonth() + 1)}${d(agora.getDate())}-` +
    `${d(agora.getHours())}${d(agora.getMinutes())}${d(agora.getSeconds())}`
  )
}

function vacuum_into(banco: DatabaseSync, destino: string): void {
  banco.prepare('VACUUM INTO ?').run(destino)
}

// D3 · Sem ponteiro: se o banco padrão aponta (workspace_caminho) para outra pasta existente,
// leva uma cópia dele para lá. Devolve a pasta unificada ou null. Falhas: só log.
function unificar_legado(config: Config): string | null {
  const caminho_padrao = path.join(config.workspace_padrao, NOME_BANCO)
  if (!fs.existsSync(caminho_padrao)) return null
  let banco: DatabaseSync | null = null
  let destino_criado: string | null = null
  try {
    banco = new DatabaseSync(caminho_padrao)
    let alvo: string | null
    try {
      alvo = obter_config(banco, CHAVE_CAMINHO)
    } catch {
      return null
    }
    if (alvo === null || mesmo_caminho(alvo, config.workspace_padrao) || !pasta_existe(alvo)) return null

    const data = carimbo()
    // 1. Backup do banco padrão.
    const dir_backups = path.join(config.workspace_padrao, 'backups')
    fs.mkdirSync(dir_backups, { recursive: true })
    vacuum_into(banco, path.join(dir_backups, `gangoy-antes-unificar-${data}.sqlite`))
    // 2. Órfão no destino vira .bak (o -wal/-shm acompanha o nome, para continuar abrível).
    const destino = path.join(alvo, NOME_BANCO)
    if (fs.existsSync(destino)) {
      const bak = path.join(alvo, `${NOME_BANCO}.orfao-${data}.bak`)
      fs.renameSync(destino, bak)
      for (const sufixo of ['-wal', '-shm']) {
        if (fs.existsSync(destino + sufixo)) fs.renameSync(destino + sufixo, bak + sufixo)
      }
    }
    // 3. Cópia consistente para o destino.
    destino_criado = destino
    vacuum_into(banco, destino)
    // 4. Fecha o padrão (fica intacto) e 5. grava o ponteiro.
    banco.close()
    banco = null
    gravar_ponteiro(config.dir_dados, { caminho: alvo })
    console.log(`[api] Banco legado unificado no workspace ${alvo}`)
    return alvo
  } catch (erro) {
    console.warn('[api] Falha ao unificar o banco legado; usando o banco padrão:', erro)
    if (destino_criado !== null) {
      try {
        fs.rmSync(destino_criado, { force: true })
      } catch {
        // só log acima
      }
    }
    return null
  } finally {
    if (banco?.isOpen) banco.close()
  }
}

export function resolver_banco_boot(config: Config): BancoBoot {
  const ponteiro = ler_ponteiro(config.dir_dados)
  if (ponteiro !== null && pasta_existe(ponteiro.caminho)) {
    return { caminho_banco: path.join(ponteiro.caminho, NOME_BANCO), workspace: ponteiro.caminho }
  }
  if (ponteiro === null) {
    const unificado = unificar_legado(config)
    if (unificado !== null) return { caminho_banco: path.join(unificado, NOME_BANCO), workspace: unificado }
  }
  return { caminho_banco: path.join(config.workspace_padrao, NOME_BANCO), workspace: null }
}

function banco_integro(banco: DatabaseSync): boolean {
  try {
    const linha = banco.prepare('PRAGMA integrity_check').get() as Record<string, unknown> | undefined
    return linha !== undefined && Object.values(linha)[0] === 'ok'
  } catch {
    return false
  }
}

// D2 · Depois de abrir o banco: grava workspace_caminho e apaga a origem de uma mudança.
export function concluir_boot(banco: DatabaseSync, config: Config, resolvido: BancoBoot): void {
  if (resolvido.workspace === null) return
  const atual = resolvido.workspace
  definir_config(banco, CHAVE_CAMINHO, atual)

  const ponteiro = ler_ponteiro(config.dir_dados)
  const origem = ponteiro?.apagar_origem
  if (ponteiro === null || origem === undefined || !banco_integro(banco)) return
  if (!mesmo_caminho(origem, atual) && !eh_raiz_de_drive(origem)) {
    try {
      fs.rmSync(origem, { recursive: true, force: true })
      console.log(`[api] Workspace de origem apagado: ${origem}`)
    } catch (erro) {
      console.warn(`[api] Não foi possível apagar a origem ${origem}:`, erro)
      return
    }
  } else {
    console.warn(`[api] Origem não apagada (é o workspace atual ou a raiz do drive): ${origem}`)
  }
  try {
    gravar_ponteiro(config.dir_dados, { caminho: ponteiro.caminho })
  } catch (erro) {
    console.warn('[api] Não foi possível regravar o ponteiro do workspace:', erro)
  }
}
