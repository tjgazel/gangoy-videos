// episodio-editavel · 1.5 · POST /api/projetos/:id/cenas/:ordem/midia: enfileira só a mídia da cena que falta
// ou está desatualizada (ou tudo, com refazer). Servidor real, banco e workspace temporários, manipuladores fake (não drenam).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { CATALOGO_IMAGEM_FAKE, instalar_kit_imagem } from '../../apoio/kit_imagem_fake'
import { criar_projeto, obter_projeto, type Projeto } from '../../../backend/projetos/projetos'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { assinatura_imagem_atual, assinatura_video_atual, assinatura_voz_atual } from '../../../backend/midia/assinatura_cena'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import type { RespostaJobs } from '../../apoio/aguardar_jobs'
import { canal_semente } from '../../apoio/canal_semente'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}
// kits-e-motores · 4.5 · catalogo[0] = FLUX.2 klein do kit `imagem` falso.
const catalogo: ModeloCatalogo[] = CATALOGO_IMAGEM_FAKE
const nada = async (): Promise<void> => undefined

let dir: string
let workspace: string
let raiz: string
let inst: InstanciaServidor
let base: string

async function subir(instalar_checkpoint = true): Promise<void> {
  raiz = path.join(dir, 'raiz')
  if (instalar_checkpoint) {
    instalar_kit_imagem(raiz, catalogo)
  }
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    deps_modelos: { raiz, catalogo },
    manipuladores: { sintetizar_voz: nada, render_imagem: nada, render_video: nada, render_movimento: nada },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: workspace }),
  })
  expect(res.status).toBe(200)
}

function arquivo(projeto: Projeto, ordem: number, nome: string): void {
  const pasta = pasta_cena(workspace, projeto.alias, ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, nome), 'x')
}

// Projeto com 3 cenas no episódio 1 (todas com fala) e 1 no episódio 2, tudo em dia.
function montar(): Projeto {
  const criado = criar_projeto(inst.banco, {
    canal_id: canal_semente(inst.banco),
    titulo: 'Episódio mídia', descricao: 'd', resolucao: '720p', duracao_cena_s: 5,
    num_cenas: 4, modo_voz: 'narrado', voz_narrador: 'pf_dora',
  })
  const ins = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (let o = 1; o <= 4; o++) {
    ins.run(`c${o}`, criado.id, o, `Cena ${o}`, `Scene ${o} at the beach`, `Fala ${o}`, 'narrador', `abcdef012345678${o}`, Date.now(), o === 4 ? 2 : 1)
  }
  const projeto = obter_projeto(inst.banco, criado.id)!
  for (let o = 1; o <= 4; o++) {
    for (const nome of ['audio.wav', 'imagem.png', 'video.mp4']) arquivo(projeto, o, nome)
    inst.banco
      .prepare('UPDATE cenas SET assinatura_voz = ?, assinatura_imagem = ? WHERE projeto_id = ? AND ordem = ?')
      .run(assinatura_voz_atual(inst.banco, projeto, o), assinatura_imagem_atual(inst.banco, projeto, o), projeto.id, o)
    inst.banco
      .prepare('UPDATE cenas SET assinatura_video = ? WHERE projeto_id = ? AND ordem = ?')
      .run(assinatura_video_atual(inst.banco, projeto, o, workspace), projeto.id, o)
  }
  return projeto
}

const pedir = (id: string, ordem: number | string, corpo?: unknown): Promise<Response> =>
  fetch(`${base}/api/projetos/${id}/cenas/${ordem}/midia`, {
    method: 'POST',
    ...(corpo === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
  })

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-cenamidia-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

describe('episodio-editavel 1.5 — POST /api/projetos/:id/cenas/:ordem/midia', () => {
  it('Só a voz da fala editada: cena 3 em dia, fala editada, só o job de voz da cena 3', async () => {
    await subir()
    const p = montar()
    inst.banco.prepare("UPDATE cenas SET assinatura_voz = 'antiga' WHERE projeto_id = ? AND ordem = 3").run(p.id)
    const res = await pedir(p.id, 3)
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`voz:${p.id}:cena_3`])
    expect(listar_jobs(inst.banco).map((j) => j.nome)).toEqual(['sintetizar_voz'])
  })

  it('vídeo ausente com imagem em dia: enfileira só o vídeo da cena', async () => {
    await subir()
    const p = montar()
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'video.mp4'))
    const res = await pedir(p.id, 3)
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`video:${p.id}:cena_3`])
  })

  it('voz desatualizada e vídeo ausente com imagem em dia: o vídeo espera a voz da cena terminar', async () => {
    await subir()
    const p = montar()
    inst.banco.prepare("UPDATE cenas SET assinatura_voz = 'antiga' WHERE projeto_id = ? AND ordem = 3").run(p.id)
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'video.mp4'))
    const res = await pedir(p.id, 3)
    expect(res.status).toBe(202)
    // Na resposta só a voz: o vídeo é enfileirado depois que ela termina (a duração do clipe vem do áudio).
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`voz:${p.id}:cena_3`])
    await vi.waitFor(() => expect(listar_jobs(inst.banco).map((j) => j.nome).sort()).toEqual(['render_video', 'sintetizar_voz']))
  })

  it('Refazer tudo: voz e imagem, com o vídeo encadeado à imagem', async () => {
    await subir()
    const p = montar()
    const res = await pedir(p.id, 3, { refazer: true })
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`voz:${p.id}:cena_3`, `imagem:${p.id}:cena_3`])
    const jobs = listar_jobs(inst.banco)
    expect(jobs.map((j) => j.nome).sort()).toEqual(['render_imagem', 'sintetizar_voz'])
    const imagem = jobs.find((j) => j.nome === 'render_imagem')!
    // Encadeado é o padrão: o parâmetro só aparece (false) quando o vídeo não deve seguir a imagem.
    const parametros = JSON.parse(imagem.parametros as string)
    expect(parametros).toMatchObject({ ordem: 3 })
    expect(parametros.encadear_video).toBeUndefined()
  })

  it('nada a fazer e sem refazer: 200 com lista vazia; cena inexistente e projeto ausente: 404', async () => {
    await subir()
    const p = montar()
    const res = await pedir(p.id, 3)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ jobs: [] })
    expect(listar_jobs(inst.banco)).toEqual([])
    expect((await pedir(p.id, 99)).status).toBe(404)
    expect((await pedir('nao-existe', 3)).status).toBe(404)
  })

  it('sem inglês: 409 e nenhum job', async () => {
    await subir()
    const p = montar()
    inst.banco.prepare("UPDATE cenas SET prompt_visual = '' WHERE projeto_id = ? AND ordem = 3").run(p.id)
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'imagem.png'))
    const res = await pedir(p.id, 3)
    expect(res.status).toBe(409)
    expect(listar_jobs(inst.banco)).toEqual([])
  })

  it('sem checkpoint instalado: 422 quando há imagem a gerar', async () => {
    await subir(false)
    const p = montar()
    expect((await pedir(p.id, 3, { refazer: true })).status).toBe(422)
  })
})
