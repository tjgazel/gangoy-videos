// movimento-real-comfyui · 1.1 · Campos `modelo_movimento` e `fallback_ken_burns` do projeto
// (spec projetos): default, persistência e valor inválido.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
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

const corpo = { titulo: 'Projeto Mov', num_cenas: 2 }

let dir: string
let inst: InstanciaServidor | null = null
let base: string

async function subir(): Promise<void> {
  inst = criar_servidor({ caminho_banco: ':memory:', porta: 0, fonte_recursos: fonte_sem_gpu })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
}

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: unknown): Promise<Response> {
  if (metodo === 'POST' && url === '/api/projetos') dados = { ...(dados as object), canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }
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
    expect(criado.projeto.modelo_movimento).toBe('wan')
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
