// episodios-e-documento · 5.2 · D8 · Exportação e estado da montagem por episódio.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_cena, pasta_projeto } from '../../../backend/nucleo/caminhos'
import type { EstadoMontagem } from '../../../compartilhado/contratos/montagem'
import { canal_padrao } from '../../apoio/canal_padrao'

let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rexpep-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    ffmpeg: async (_binario, args) => {
      writeFileSync(args[args.length - 1], 'mp4-falso')
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: workspace }),
  })
  expect(res.status).toBe(200)
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

// `episodios[i]` é o episódio da cena i+1.
async function criar_projeto(episodios: number[]): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto Episódios', modelo: 'm', num_cenas: episodios.length, canal_id: await canal_padrao(base) }),
  })
  expect(res.status).toBe(201)
  const { projeto } = (await res.json()) as { projeto: { id: string; alias: string } }
  const insere = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  episodios.forEach((ep, i) => {
    insere.run(`cena-${projeto.id}-${i + 1}`, projeto.id, i + 1, `desc ${i + 1}`, `fala ${i + 1}`, 'narrador', '1', Date.now(), ep)
  })
  return projeto
}

function gravar(alias: string, ordem: number, arquivo: string): void {
  const pasta = pasta_cena(workspace, alias, ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, arquivo), 'x')
}

function exportar(id: string, corpo?: unknown): Promise<Response> {
  return fetch(`${base}/api/exportar/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
}

describe('episodios-e-documento 5.2 — exportação por episódio', () => {
  it('Episódio incompleto: só as cenas do episódio pedido são validadas', async () => {
    const p = await criar_projeto([1, 1, 2, 2])
    // Ep 1 sem o vídeo da cena 2; ep 2 completo.
    gravar(p.alias, 1, 'video.mp4')
    gravar(p.alias, 1, 'audio.wav')
    gravar(p.alias, 2, 'audio.wav')
    for (const ordem of [3, 4]) {
      gravar(p.alias, ordem, 'video.mp4')
      gravar(p.alias, ordem, 'audio.wav')
    }

    const ok = await exportar(p.id, { episodio: 2 })
    expect(ok.status).toBe(202)
    const corpo = (await ok.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(corpo.jobs).toEqual([{ id: expect.any(String), referencia: `export:${p.id}:ep_2` }])
    const job = listar_jobs(inst.banco).find((j) => j.nome === 'exportar')
    expect(job).toBeDefined()
    expect(job!.referencia).toBe(`export:${p.id}:ep_2`)
    const parametros = JSON.parse(job!.parametros as string) as Record<string, unknown>
    expect(parametros).toMatchObject({ episodio: 2, ordens: [3, 4], multi_episodio: true, alias: p.alias, num_cenas: 4 })

    const falha = await exportar(p.id, { episodio: 1 })
    expect(falha.status).toBe(422)
    const erro = (await falha.json()) as { problemas: Array<{ campo: string; mensagem: string }> }
    expect(erro.problemas).toEqual([{ campo: 'cena_2', mensagem: 'sem video.mp4' }])
    expect(listar_jobs(inst.banco).filter((j) => j.nome === 'exportar')).toHaveLength(1)
  })

  it('multi sem episodio → 422 pedindo o episódio, sem job', async () => {
    const p = await criar_projeto([1, 2])
    const res = await exportar(p.id)
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toContain('episódio')
    expect(corpo.sugestao).toContain('Informe o episódio')
    expect(listar_jobs(inst.banco).filter((j) => j.nome === 'exportar')).toHaveLength(0)
  })

  it('episódio único mantém a referência e o payload de antes', async () => {
    const p = await criar_projeto([1, 1])
    for (const ordem of [1, 2]) {
      gravar(p.alias, ordem, 'video.mp4')
      gravar(p.alias, ordem, 'audio.wav')
    }
    const res = await exportar(p.id)
    expect(res.status).toBe(202)
    const job = listar_jobs(inst.banco).find((j) => j.nome === 'exportar')
    expect(job!.referencia).toBe(`export:${p.id}:final`)
    expect(Object.keys(JSON.parse(job!.parametros as string)).sort()).toEqual(['alias', 'cenas', 'num_cenas', 'workspace'])
  })

  it('montagem com 2 episódios devolve episodios[] por episódio', async () => {
    const p = await criar_projeto([1, 2, 2])
    inst.banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, ?, ?, ?)').run(p.id, 1, 'Começo', 'r1')
    for (const ordem of [1, 2, 3]) gravar(p.alias, ordem, 'video.mp4')
    // Final do episódio 2 mais novo que as cenas dele; o do 1 não existe.
    const pasta = pasta_projeto(workspace, p.alias)
    const final2 = path.join(pasta, 'video_final_ep2.mp4')
    writeFileSync(final2, 'mp4')
    const futuro = new Date(Date.now() + 60_000)
    utimesSync(final2, futuro, futuro)

    const res = await fetch(`${base}/api/projetos/${p.id}/montagem`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as EstadoMontagem
    expect(corpo.final.presente).toBe(false)
    expect(corpo.episodios).toHaveLength(2)
    const [ep1, ep2] = corpo.episodios
    expect(ep1).toMatchObject({
      numero: 1,
      titulo: 'Começo',
      cenas: 1,
      final: { url: `/api/midia/${p.id}/video_final_ep1.mp4`, existe: false, desatualizado: false },
    })
    expect(ep2).toMatchObject({
      numero: 2,
      titulo: '',
      cenas: 2,
      final: { url: `/api/midia/${p.id}/video_final_ep2.mp4`, existe: true, desatualizado: false },
    })
    expect(ep1.duracao_s).toBeGreaterThan(0)
    expect(ep2.duracao_s).toBeGreaterThan(ep1.duracao_s)

    // Vídeo de cena do episódio 2 refeito depois do final → só o ep 2 fica desatualizado.
    const novo = new Date(Date.now() + 120_000)
    utimesSync(path.join(pasta_cena(workspace, p.alias, 3), 'video.mp4'), novo, novo)
    const res2 = await fetch(`${base}/api/projetos/${p.id}/montagem`)
    const corpo2 = (await res2.json()) as EstadoMontagem
    expect(corpo2.episodios[1].final.desatualizado).toBe(true)
    expect(corpo2.episodios[0].final.desatualizado).toBe(false)
  })
})
