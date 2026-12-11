// migrar-workspace · 2.2 (D3) · Unificação do banco legado no boot sem ponteiro.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { config_padrao, type Config } from '../../../backend/nucleo/config'
import { abrir_banco, definir_config } from '../../../backend/nucleo/banco'
import { resolver_banco_boot } from '../../../backend/sistema/boot_workspace'
import { ler_ponteiro } from '../../../backend/sistema/ponteiro_workspace'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'

let raiz: string
let config: Config
let bancos: DatabaseSync[]

beforeEach(() => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'gangoy-unificar-'))
  config = { ...config_padrao(), dir_dados: path.join(raiz, 'dados'), workspace_padrao: path.join(raiz, 'padrao') }
  bancos = []
})

afterEach(() => {
  for (const b of bancos) if (b.isOpen) b.close()
  fs.rmSync(raiz, { recursive: true, force: true })
})

function abrir(caminho: string): DatabaseSync {
  const b = abrir_banco(caminho)
  bancos.push(b)
  return b
}

function contar_projetos(caminho: string): number {
  const b = abrir(caminho)
  const n = (b.prepare('SELECT COUNT(*) AS n FROM projetos').get() as { n: number }).n
  b.close()
  return n
}

function preparar_padrao(workspace_caminho: string): string {
  const caminho = path.join(config.workspace_padrao, 'gangoy.sqlite')
  const b = abrir(caminho)
  const inserir = b.prepare('INSERT INTO projetos (id, titulo, canal_id, criado_em, atualizado_em, formato) VALUES (?, ?, ?, 1, 1, ?)')
  const canal_id = canal_semente(b)
  inserir.run('p1', 'Projeto 1', canal_id, formato_json_padrao_teste())
  inserir.run('p2', 'Projeto 2', canal_id, formato_json_padrao_teste())
  definir_config(b, 'workspace_caminho', workspace_caminho)
  b.close()
  return caminho
}

describe('unificação do banco legado', () => {
  it('Dados divididos unificados', () => {
    const destino = path.join(raiz, 'destino')
    abrir(path.join(destino, 'gangoy.sqlite')).close()
    const caminho_padrao = preparar_padrao(destino)

    const resolvido = resolver_banco_boot(config)

    expect(resolvido.caminho_banco).toBe(path.join(destino, 'gangoy.sqlite'))
    expect(contar_projetos(resolvido.caminho_banco)).toBe(2)
    const arquivos_destino = fs.readdirSync(destino)
    expect(arquivos_destino.some((a) => /^gangoy\.sqlite\.orfao-\d{8}-\d{6}\.bak$/.test(a))).toBe(true)
    const backups = fs.readdirSync(path.join(config.workspace_padrao, 'backups'))
    expect(backups.some((a) => /^gangoy-antes-unificar-\d{8}-\d{6}\.sqlite$/.test(a))).toBe(true)
    expect(ler_ponteiro(config.dir_dados)).toEqual({ caminho: destino })
    expect(contar_projetos(caminho_padrao)).toBe(2)
  })

  it('workspace_caminho igual ao padrão não faz nada', () => {
    const caminho_padrao = preparar_padrao(config.workspace_padrao)

    const resolvido = resolver_banco_boot(config)

    expect(resolvido).toEqual({ caminho_banco: caminho_padrao, workspace: null })
    expect(ler_ponteiro(config.dir_dados)).toBeNull()
    expect(fs.existsSync(path.join(config.workspace_padrao, 'backups'))).toBe(false)
  })
})
