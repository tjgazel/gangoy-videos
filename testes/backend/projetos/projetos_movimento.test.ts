// movimento-real-comfyui · 1.1 · Campos `modelo_movimento` e `fallback_ken_burns` do projeto
// (spec projetos): default, persistência, valor inválido e migração de projetos existentes.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

const corpo = { titulo: 'Projeto Mov', modelo: 'm', num_cenas: 2 }

let dir: string
let inst: InstanciaServidor | null = null
let base: string

async function subir(): Promise<void> {
  inst = criar_servidor({ caminho_banco: ':memory:', porta: 0, fonte_recursos: fonte_sem_gpu })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
}

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: unknown): Promise<Response> {
  if (metodo === 'POST' && url === '/api/projetos') dados = { ...(dados as object), canal_id: await canal_padrao(base) }
  return fetch(`${base}${url}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  })
}

type ProjetoMov = { id: string; modo_video: string; modelo_movimento: string; fallback_ken_burns: boolean }

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-mov-'))
})

afterEach(async () => {
  await inst?.parar()
  inst = null
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('campos de movimento do projeto (API)', () => {
  it('default na criação e persistência na atualização', async () => {
    await subir()
    const criado = (await (await enviar('POST', '/api/projetos', corpo)).json()) as { projeto: ProjetoMov }
    expect(criado.projeto.modo_video).toBe('ken_burns')
    expect(criado.projeto.modelo_movimento).toBe('ltx')
    expect(criado.projeto.fallback_ken_burns).toBe(true)

    const res = await enviar('PUT', `/api/projetos/${criado.projeto.id}`, {
      ...corpo, modo_video: 'movimento', modelo_movimento: 'wan', fallback_ken_burns: false,
    })
    expect(res.status).toBe(200)
    const atualizado = (await res.json()) as { projeto: ProjetoMov }
    expect(atualizado.projeto.modo_video).toBe('movimento')
    expect(atualizado.projeto.modelo_movimento).toBe('wan')
    expect(atualizado.projeto.fallback_ken_burns).toBe(false)

    const lido = (await (await fetch(`${base}/api/projetos/${criado.projeto.id}`)).json()) as { projeto: ProjetoMov }
    expect(lido.projeto.modelo_movimento).toBe('wan')
    expect(lido.projeto.fallback_ken_burns).toBe(false)
  })

  it('valor inválido responde 400 citando o campo', async () => {
    await subir()
    const criado = (await (await enviar('POST', '/api/projetos', corpo)).json()) as { projeto: ProjetoMov }
    const url = `/api/projetos/${criado.projeto.id}`
    for (const [campo, valor] of [['modelo_movimento', 'sora'], ['modo_video', 'slideshow']] as const) {
      const res = await enviar('PUT', url, { ...corpo, [campo]: valor })
      expect(res.status).toBe(400)
      const erro = (await res.json()) as { erro: string; problemas?: { campo: string }[] }
      expect(erro.problemas?.[0]?.campo).toBe(campo)
    }
  })
})

describe('migration 014 sobre projetos existentes', () => {
  it('projetos antigos ganham os defaults e reaplicar não falha', () => {
    const origem = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
    const dir_mig = path.join(dir, 'migrations')
    mkdirSync(dir_mig)
    for (const nome of readdirSync(origem).filter((n) => n.endsWith('.sql') && n < '014')) {
      copyFileSync(path.join(origem, nome), path.join(dir_mig, nome))
    }
    const caminho = path.join(dir, 'b.sqlite')
    const antigo = abrir_banco(caminho, { dir_migrations: dir_mig })
    antigo.prepare(
      `INSERT INTO projetos (id, titulo, descricao, modelo, estilo, resolucao, duracao_cena_s, num_cenas,
         alias, enredo, criado_em, atualizado_em)
       VALUES ('p1', 'Antigo', '', 'm', NULL, '720p', 5, 2, 'antigo', NULL, 1, 1)`,
    ).run()
    antigo.close()
    // Até a 040: a 041 (estudio-base) apaga os projetos antigos.
    for (const nome of readdirSync(origem).filter((n) => n.endsWith('.sql') && n >= '014' && n < '041')) {
      copyFileSync(path.join(origem, nome), path.join(dir_mig, nome))
    }

    const completo = abrir_banco(caminho, { dir_migrations: dir_mig })
    const linha = completo.prepare('SELECT modo_video, modelo_movimento, fallback_ken_burns FROM projetos WHERE id = ?')
      .get('p1') as Record<string, unknown>
    expect(linha).toMatchObject({ modo_video: 'ken_burns', modelo_movimento: 'ltx', fallback_ken_burns: 1 })
    completo.close()

    const de_novo = abrir_banco(caminho, { dir_migrations: dir_mig })
    expect(de_novo.prepare('SELECT COUNT(*) AS n FROM projetos').get()).toMatchObject({ n: 1 })
    de_novo.close()
  })
})
