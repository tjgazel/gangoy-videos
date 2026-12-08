// voz-provedores · 2.5 · Trava de custo no lote do episódio (POST /api/projetos/:id/episodios/:n/midia;
// spec voz-tts — 'Consumo de voz'; design D6). Cena que vai de fato sintetizar voz ElevenLabs exige
// `confirmar_custo: true`; sem isso, 422 { erro, resumo } e NENHUM job (nem de imagem). Só Kokoro e a
// mídia de cena avulsa (/cenas/:ordem/midia) seguem sem trava. Servidor real, manipuladores fake.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { pasta_modelo, type ModeloCatalogo } from '../backend/modulos/catalogo_modelos'
import { criar_projeto, type Projeto } from '../backend/modulos/projetos'
import { criar_personagem } from '../backend/modulos/personagens'
import { listar_jobs } from '../backend/modulos/fila_jobs'
import { mes_atual, type CustoVoz } from '../backend/modulos/consumo_voz'
import type { FonteRecursos } from '../backend/modulos/perfil_recursos'
import type { RespostaJobs } from './apoio/aguardar_jobs'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}
const catalogo: ModeloCatalogo[] = [
  { id: 'ckpt_teste', nome: 'Checkpoint', tipo: 'checkpoint', arquivo: 'ckpt_teste.safetensors', url: 'http://127.0.0.1:1/x', tamanho_bytes: 8, sha256: 'x' },
]
const nada = async (): Promise<void> => undefined
const FALA = 'Olá, eu sou a Lia.'

let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-epcusto-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  const raiz = path.join(dir, 'raiz')
  mkdirSync(pasta_modelo(catalogo[0], raiz), { recursive: true })
  writeFileSync(path.join(pasta_modelo(catalogo[0], raiz), catalogo[0].arquivo), Buffer.alloc(8, 1))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    deps_modelos: { raiz, catalogo },
    manipuladores: { sintetizar_voz: nada, render_imagem: nada, render_video: nada, render_movimento: nada },
    config: { elevenlabs_cota_creditos_mensal: 1000, elevenlabs_preco_credito_usd: 0.01, elevenlabs_cambio_brl: 5 },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: workspace }),
  })
  expect(res.status).toBe(200)
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

// Projeto 'local' (a trava não depende de provedor_elenco) com 2 cenas no episódio 1, faladas por Lia.
function montar(voz_lia: string): Projeto {
  const p = criar_projeto(inst.banco, {
    titulo: 'Episódio custo', descricao: 'd', modelo: 'm', estilo: null, resolucao: '720p', duracao_cena_s: 5,
    num_cenas: 2, modo_voz: 'personagens', voz_narrador: 'pf_dora', checkpoint: catalogo[0].arquivo, provedor_elenco: 'local',
  })
  criar_personagem(inst.banco, p.id, { nome: 'Lia', descricao_visual: 'mulher ruiva', voz: voz_lia, genero: 'feminino' })
  inst.banco.prepare("UPDATE personagens SET descricao_visual_en = 'red-haired woman' WHERE projeto_id = ?").run(p.id)
  const ins = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (let o = 1; o <= 2; o++) ins.run(`c${o}`, p.id, o, `Cena ${o}`, `Scene ${o} at the beach`, FALA, 'Lia', `abcdef012345678${o}`, Date.now(), 1)
  return p
}

const pedir = (url: string, corpo?: unknown): Promise<Response> =>
  fetch(`${base}${url}`, {
    method: 'POST',
    ...(corpo === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
  })

describe('voz-provedores 2.5 — trava de custo no lote do episódio', () => {
  it('voz ElevenLabs sem confirmação: 422 com o resumo e nenhum job (nem de imagem)', async () => {
    const p = montar('eleven/voz-onze-1')
    const res = await pedir(`/api/projetos/${p.id}/episodios/1/midia`)
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as { erro: string; resumo: CustoVoz }
    expect(corpo.erro).toBe('Custo de síntese em lote. Confirme para continuar.')
    expect(corpo.resumo).toMatchObject({
      mes: mes_atual(),
      previsto: { por_provedor: { kokoro: 0, eleven: FALA.length * 2 }, creditos: FALA.length * 2 },
      cota: { creditos: 1000 },
    })
    expect(listar_jobs(inst.banco)).toHaveLength(0)
  })

  it('com confirmar_custo: true, 202 e os jobs de voz e imagem enfileirados', async () => {
    const p = montar('eleven/voz-onze-1')
    const res = await pedir(`/api/projetos/${p.id}/episodios/1/midia`, { confirmar_custo: true })
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([
      `voz:${p.id}:cena_1`, `imagem:${p.id}:cena_1`, `voz:${p.id}:cena_2`, `imagem:${p.id}:cena_2`,
    ])
  })

  it('só Kokoro: 202 sem confirmação', async () => {
    const p = montar('pf_dora')
    const res = await pedir(`/api/projetos/${p.id}/episodios/1/midia`, { tipos: ['voz'] })
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${p.id}:cena_1`, `voz:${p.id}:cena_2`])
  })

  it('sem "voz" nos tipos, a voz paga não trava o lote', async () => {
    const p = montar('eleven/voz-onze-1')
    const res = await pedir(`/api/projetos/${p.id}/episodios/1/midia`, { tipos: ['imagem'] })
    expect(res.status).toBe(202)
  })

  it('cena avulsa (/cenas/:ordem/midia) com voz ElevenLabs: 202 sem trava', async () => {
    const p = montar('eleven/voz-onze-1')
    const res = await pedir(`/api/projetos/${p.id}/cenas/1/midia`)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${p.id}:cena_1`, `imagem:${p.id}:cena_1`])
  })
})
