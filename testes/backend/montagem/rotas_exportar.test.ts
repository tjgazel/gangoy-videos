// voz-e-montagem-na-tela · 3.3 · Rota POST /api/exportar/:id: pré-validação (D6) antes de
// enfileirar. 422 com `problemas` e nenhum job criado; 202 quando tudo está presente.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { canal_padrao } from '../../apoio/canal_padrao'

let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rexp-'))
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

async function criar_projeto_com_cenas(num_cenas: number): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto Exportar', modelo: 'm', num_cenas, canal_id: await canal_padrao(base) }),
  })
  expect(res.status).toBe(201)
  const { projeto } = (await res.json()) as { projeto: { id: string; alias: string } }
  const insere = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (let ordem = 1; ordem <= num_cenas; ordem++) {
    insere.run(`cena-${projeto.id}-${ordem}`, projeto.id, ordem, `desc ${ordem}`, `fala ${ordem}`, 'narrador', '1', Date.now())
  }
  return projeto
}

function gravar(alias: string, ordem: number, arquivo: string): void {
  const pasta = pasta_cena(workspace, alias, ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, arquivo), 'x')
}

describe('voz-e-montagem-na-tela 3.3 — rota de export', () => {
  it('export_recusa_com_problemas: cena 2 sem vídeo e cena 3 com fala sem áudio → 422 e nenhum job', async () => {
    const p = await criar_projeto_com_cenas(3)
    gravar(p.alias, 1, 'video.mp4')
    gravar(p.alias, 1, 'audio.wav')
    gravar(p.alias, 2, 'audio.wav')
    gravar(p.alias, 3, 'video.mp4')

    const res = await fetch(`${base}/api/exportar/${p.id}`, { method: 'POST' })
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as { erro: string; sugestao: string; problemas: Array<{ campo: string; mensagem: string }> }
    expect(corpo.erro).toBeTruthy()
    expect(corpo.sugestao).toBeTruthy()
    expect(corpo.problemas).toEqual([
      { campo: 'cena_2', mensagem: 'sem video.mp4' },
      { campo: 'cena_3', mensagem: 'sem audio.wav' },
    ])
    expect(listar_jobs(inst.banco).filter((j) => j.nome === 'exportar')).toHaveLength(0)
  })

  it('export_aceito_202: tudo presente → 202 com referência export:<id>:final', async () => {
    const p = await criar_projeto_com_cenas(2)
    for (const ordem of [1, 2]) {
      gravar(p.alias, ordem, 'video.mp4')
      gravar(p.alias, ordem, 'audio.wav')
    }
    const res = await fetch(`${base}/api/exportar/${p.id}`, { method: 'POST' })
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs).toEqual([{ id: expect.any(String), referencia: `export:${p.id}:final` }])
    const [job] = await aguardar_jobs(inst, corpo.jobs)
    expect(job.status).toBe('concluido')
  })

  it('o job revalida no início: arquivo que sumiu depois do pedido termina em erro sem chamar o ffmpeg', async () => {
    const p = await criar_projeto_com_cenas(2)
    for (const ordem of [1, 2]) gravar(p.alias, ordem, 'video.mp4')
    // sem audio.wav: a rota recusaria; o job enfileirado direto revalida com a mesma regra.
    const job = inst.executor.enfileirar({
      nome: 'exportar',
      prioridade: 'batch',
      projeto_id: p.id,
      referencia: `export:${p.id}:final`,
      parametros: { alias: p.alias, num_cenas: 2, workspace, cenas: [1, 2].map((ordem) => ({ ordem, texto_fala: 'fala', descricao: 'd' })) },
    })
    const final = await inst.executor.aguardar(job.id)
    expect(final.status).toBe('erro')
    expect(final.mensagem as string).toContain('cena_1')
    expect(final.sugestao).toBeTruthy()
  })
})

// voz-exclusiva-personagem · 3.1 · Exportação bloqueada sem voz (spec voz-tts).
describe('voz-exclusiva-personagem 3.1 — exportação sem voz de personagem', () => {
  it('Rui sem voz no modo personagens: 409 citando Rui e nenhum job; com voz: 202', async () => {
    const p = await criar_projeto_com_cenas(2)
    for (const ordem of [1, 2]) {
      gravar(p.alias, ordem, 'video.mp4')
      gravar(p.alias, ordem, 'audio.wav')
    }
    inst.banco.prepare("UPDATE projetos SET modo_voz = 'personagens' WHERE id = ?").run(p.id)
    criar_personagem(inst.banco, p.id, { nome: 'Rui', descricao_visual: 'menino' })
    const res = await fetch(`${base}/api/exportar/${p.id}`, { method: 'POST' })
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toBe('Falta voz para: Rui.')
    expect(corpo.sugestao).toContain('Personagens')
    expect(listar_jobs(inst.banco).filter((j) => j.nome === 'exportar')).toHaveLength(0)

    inst.banco.prepare("UPDATE personagens SET voz = 'voz_rui' WHERE projeto_id = ?").run(p.id)
    const ok = await fetch(`${base}/api/exportar/${p.id}`, { method: 'POST' })
    expect(ok.status).toBe(202)
    await aguardar_jobs(inst, ((await ok.json()) as RespostaJobs).jobs)
  })
})
