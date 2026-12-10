// episodio-editavel · 2.4 · POST /api/projetos/:id/episodios/:n/midia: enfileira só a mídia que falta
// ou está desatualizada. Servidor real, banco e workspace temporários, manipuladores fake (não drenam).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { criar_projeto, obter_projeto, type Projeto } from '../../../backend/projetos/projetos'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { assinatura_imagem_atual, assinatura_video_atual, assinatura_voz_atual } from '../../../backend/midia/assinatura_cena'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import type { RespostaJobs } from '../../apoio/aguardar_jobs'
import { criar_manipuladores } from '../../../backend/fila/manipuladores_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import type { ExecutorJobs, PedidoJob } from '../../../backend/fila/executor_jobs'
import { rodar_job } from '../../apoio/rodar_job'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { canal_semente } from '../../apoio/canal_semente'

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

let dir: string
let workspace: string
let raiz: string
let inst: InstanciaServidor
let base: string

async function subir(instalar_checkpoint = true): Promise<void> {
  raiz = path.join(dir, 'raiz')
  if (instalar_checkpoint) {
    mkdirSync(pasta_modelo(catalogo[0], raiz), { recursive: true })
    writeFileSync(path.join(pasta_modelo(catalogo[0], raiz), catalogo[0].arquivo), Buffer.alloc(8, 1))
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
    titulo: 'Episódio mídia', descricao: 'd', modelo: 'm', estilo: null, resolucao: '720p', duracao_cena_s: 5,
    num_cenas: 4, modo_voz: 'narrado', voz_narrador: 'pf_dora', checkpoint: catalogo[0].arquivo,
  })
  const ins = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (let o = 1; o <= 4; o++) {
    ins.run(`c${o}`, criado.id, o, `Cena ${o}`, `Scene ${o} at the beach`, `Fala ${o}`, 'narrador', `abcdef012345678${o}`, Date.now(), o === 4 ? 2 : 1)
  }
  const projeto = obter_projeto(inst.banco, criado.id)!
  const pesos = { checkpoint: catalogo[0].arquivo, lora: null }
  for (let o = 1; o <= 4; o++) {
    for (const nome of ['audio.wav', 'imagem.png', 'video.mp4']) arquivo(projeto, o, nome)
    inst.banco
      .prepare('UPDATE cenas SET assinatura_voz = ?, assinatura_imagem = ? WHERE projeto_id = ? AND ordem = ?')
      .run(assinatura_voz_atual(inst.banco, projeto, o), assinatura_imagem_atual(inst.banco, projeto, o, pesos), projeto.id, o)
    inst.banco
      .prepare('UPDATE cenas SET assinatura_video = ? WHERE projeto_id = ? AND ordem = ?')
      .run(assinatura_video_atual(inst.banco, projeto, o, workspace), projeto.id, o)
  }
  return projeto
}

const pedir = (id: string, n: number | string, corpo?: unknown): Promise<Response> =>
  fetch(`${base}/api/projetos/${id}/episodios/${n}/midia`, {
    method: 'POST',
    ...(corpo === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
  })

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-epmidia-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

describe('episodio-editavel 2.4 — POST /api/projetos/:id/episodios/:n/midia', () => {
  it('fala editada na cena 2 e cena 3 sem imagem: voz 2 e imagem 3, nada mais', async () => {
    await subir()
    const p = montar()
    inst.banco.prepare("UPDATE cenas SET assinatura_voz = 'antiga' WHERE projeto_id = ? AND ordem = 2").run(p.id)
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'imagem.png'))
    const res = await pedir(p.id, 1)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${p.id}:cena_2`, `imagem:${p.id}:cena_3`])
    const jobs = listar_jobs(inst.banco)
    expect(jobs.map((j) => j.nome).sort()).toEqual(['render_imagem', 'sintetizar_voz'])
    const imagem = jobs.find((j) => j.nome === 'render_imagem')!
    expect(JSON.parse(imagem.parametros as string)).toMatchObject({ ordem: 3, checkpoint: catalogo[0].arquivo })
    expect(imagem.prioridade).toBe('batch')
  })

  // Cena 2 sem voz e cena 3 sem imagem (episódio 1).
  function preparar_pendencias(p: Projeto): void {
    inst.banco.prepare("UPDATE cenas SET assinatura_voz = 'antiga' WHERE projeto_id = ? AND ordem = 2").run(p.id)
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'imagem.png'))
  }

  it('só as vozes: tipos ["voz"] enfileira só a voz da cena 2', async () => {
    await subir()
    const p = montar()
    preparar_pendencias(p)
    const res = await pedir(p.id, 1, { tipos: ['voz'] })
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`voz:${p.id}:cena_2`])
    expect(listar_jobs(inst.banco).map((j) => j.nome)).toEqual(['sintetizar_voz'])
  })

  it('só as imagens, sem encadear o vídeo', async () => {
    await subir()
    const p = montar()
    preparar_pendencias(p)
    const res = await pedir(p.id, 1, { tipos: ['imagem'] })
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`imagem:${p.id}:cena_3`])
    const jobs = listar_jobs(inst.banco)
    expect(jobs.map((j) => j.nome)).toEqual(['render_imagem'])
    const parametros = JSON.parse(jobs[0].parametros as string)
    expect(parametros).toMatchObject({ ordem: 3, encadear_video: false })

    // Ao concluir a imagem (ComfyUI fake), o manipulador não enfileira o vídeo.
    const comfy = http.createServer((req, resp) => {
      if (req.method === 'POST' && req.url === '/prompt') {
        req.resume()
        req.on('end', () => resp.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ prompt_id: 'p1' })))
        return
      }
      if (req.url?.startsWith('/history/')) {
        resp.writeHead(200, { 'Content-Type': 'application/json' })
        resp.end(JSON.stringify({ p1: { status: { completed: true, status_str: 'success' }, outputs: { '9': { images: [{ filename: 'c.png', subfolder: '', type: 'output' }] } } } }))
        return
      }
      if (req.url?.startsWith('/view?')) {
        resp.writeHead(200, { 'Content-Type': 'image/png' }).end(Buffer.from('PNG'))
        return
      }
      resp.writeHead(404).end()
    })
    await new Promise<void>((r) => comfy.listen(0, '127.0.0.1', r))
    try {
      const pedidos: PedidoJob[] = []
      const executor = { enfileirar: (x: PedidoJob) => (pedidos.push(x), { id: `j${pedidos.length}` }) } as unknown as ExecutorJobs
      const registro = criar_manipuladores({
        banco: inst.banco, relogio: relogio_real, url_ollama: 'http://127.0.0.1:1',
        url_comfyui: `http://127.0.0.1:${(comfy.address() as AddressInfo).port}`, obter_executor: () => executor,
      })
      const final = await rodar_job(inst.banco, 'render_imagem', registro.render_imagem!, parametros, { projeto_id: p.id })
      expect(final.status).toBe('concluido')
      expect(pedidos).toEqual([])
    } finally {
      comfy.close()
    }
  })

  it('tipo inválido: 400 em português e nenhum job', async () => {
    await subir()
    const p = montar()
    preparar_pendencias(p)
    for (const tipos of [['audio'], [], 'voz', ['voz', 'voz']]) {
      const res = await pedir(p.id, 1, { tipos })
      expect(res.status).toBe(400)
      expect(typeof ((await res.json()) as { erro: string }).erro).toBe('string')
    }
    expect(listar_jobs(inst.banco)).toEqual([])
  })

  it('só vídeo: entra com imagem em dia e vídeo ausente; sem imagem em dia, não', async () => {
    await subir()
    const p = montar()
    rmSync(path.join(pasta_cena(workspace, p.alias, 1), 'video.mp4'))
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'imagem.png'))
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'video.mp4'))
    const res = await pedir(p.id, 1, { tipos: ['video'] })
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`video:${p.id}:cena_1`])
  })

  it('vídeo ausente com imagem em dia: enfileira o vídeo já', async () => {
    await subir()
    const p = montar()
    rmSync(path.join(pasta_cena(workspace, p.alias, 1), 'video.mp4'))
    const res = await pedir(p.id, 1)
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs.map((j) => j.referencia)).toEqual([`video:${p.id}:cena_1`])
  })

  it('tudo em dia: 200 com lista vazia; episódio sem cenas e projeto ausente: 404', async () => {
    await subir()
    const p = montar()
    const res = await pedir(p.id, 1)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ jobs: [] })
    expect(listar_jobs(inst.banco)).toEqual([])
    expect((await pedir(p.id, 9)).status).toBe(404)
    expect((await pedir('nao-existe', 1)).status).toBe(404)
  })

  it('sem checkpoint instalado: 422 só quando há imagem a gerar', async () => {
    await subir(false)
    const p = montar()
    inst.banco.prepare('UPDATE cenas SET assinatura_voz = ? WHERE projeto_id = ? AND ordem = 2').run('antiga', p.id)
    // Só voz pendente: não precisa de pesos.
    expect((await pedir(p.id, 1)).status).toBe(202)
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'imagem.png'))
    const res = await pedir(p.id, 1)
    expect(res.status).toBe(422)
  })
})

// voz-exclusiva-personagem · 3.1 · Bloqueio de áudio e vídeo sem voz (spec voz-tts).
describe('voz-exclusiva-personagem 3.1 — mídia do episódio sem voz de personagem', () => {
  // Modo "personagens" com "Rui" sem voz; cena 2 com a voz pendente e cena 3 sem imagem.
  function montar_sem_voz(): Projeto {
    const p = montar()
    inst.banco.prepare("UPDATE projetos SET modo_voz = 'personagens' WHERE id = ?").run(p.id)
    criar_personagem(inst.banco, p.id, { nome: 'Rui', descricao_visual: 'menino' })
    inst.banco.prepare("UPDATE cenas SET assinatura_voz = 'antiga' WHERE projeto_id = ? AND ordem = 2").run(p.id)
    rmSync(path.join(pasta_cena(workspace, p.alias, 3), 'imagem.png'))
    return obter_projeto(inst.banco, p.id)!
  }

  it('Rui sem voz: 409 citando Rui e nenhum job (mídia completa, só voz ou só vídeo)', async () => {
    await subir()
    const p = montar_sem_voz()
    rmSync(path.join(pasta_cena(workspace, p.alias, 1), 'video.mp4'))
    for (const corpo of [undefined, { tipos: ['voz'] }, { tipos: ['video'] }]) {
      const res = await pedir(p.id, 1, corpo)
      expect(res.status).toBe(409)
      const erro = (await res.json()) as { erro: string; sugestao: string }
      expect(erro.erro).toContain('Rui')
      expect(erro.sugestao).toMatch(/Personagens/)
    }
    expect(listar_jobs(inst.banco)).toEqual([])
  })

  it('só as imagens: aceito mesmo com Rui sem voz', async () => {
    await subir()
    const p = montar_sem_voz()
    const res = await pedir(p.id, 1, { tipos: ['imagem'] })
    expect(res.status).toBe(202)
    expect(listar_jobs(inst.banco).map((j) => j.nome)).toEqual(['render_imagem'])
  })

  it('depois de dar voz a Rui: aceito', async () => {
    await subir()
    const p = montar_sem_voz()
    inst.banco.prepare("UPDATE personagens SET voz = 'voz_rui' WHERE projeto_id = ? AND nome = 'Rui'").run(p.id)
    const res = await pedir(p.id, 1, { tipos: ['voz'] })
    expect(res.status).toBe(202)
    expect(listar_jobs(inst.banco).map((j) => j.nome)).toEqual(['sintetizar_voz'])
  })
})
