// descobrir-canais · 5.2 · Estudo automático ao cadastrar (spec estudo-referencias: "Estudo automático
// ao cadastrar"). yt-dlp e sonda da ferramenta simulados; o `estudar_video` falso fica executando.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { SondaDownload } from '../../../backend/ferramentas/instalar_download'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { criar_referencias } from '../../../backend/referencias/referencias'
import type { ItemVideo } from '../../../backend/referencias/youtube_download'
import type { FichaVideo, RespostaReferencia } from '../../../compartilhado/contratos/referencias'

const DIA = 86_400_000
const agora = Date.now()
const URL_CANAL = 'https://www.youtube.com/@CanalAuto'

// 20 vídeos longos, do mais novo para o mais antigo, com views crescentes para os mais antigos.
const itens: ItemVideo[] = Array.from({ length: 20 }, (_, i) => ({
  id: `vid${String(i).padStart(2, '0')}xxxxxx`.slice(0, 11),
  titulo: `Vídeo ${i}`,
  duracao_s: 600,
  views: 1000 + i * 500,
  publicado_em: new Date(agora - (i + 1) * 7 * DIA).toISOString(),
}))

let inst: InstanciaServidor | null = null
const pastas: string[] = []
let ferramenta_pronta = true
let listagem_falha = false

afterEach(async () => {
  await inst?.parar()
  inst = null
  for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true })
  ferramenta_pronta = true
  listagem_falha = false
})

async function subir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ref-auto-'))
  const ws = mkdtempSync(path.join(tmpdir(), 'gangoy-ref-auto-ws-'))
  pastas.push(dir, ws)
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    deps_referencias: {
      sondar_download: async (): Promise<SondaDownload> => (ferramenta_pronta ? { estado: 'pronto', motivo: 'ok' } : { estado: 'nao_instalado', motivo: 'sem yt-dlp' }),
      youtube: () => ({
        async listar_canal(_url: string, ao_nome?: (nome: string) => void): Promise<ItemVideo[]> {
          if (listagem_falha) throw new ErroOperacional('O YouTube recusou o download.', 'Tente mais tarde.')
          ao_nome?.('Canal Auto')
          return itens.map((i) => ({ ...i }))
        },
        async obter_video(): Promise<ItemVideo> {
          return itens[0]
        },
      }),
    },
    manipuladores: {
      estudar_video: ({ signal }: ApoioJob) => new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true })),
      resumir_canal: async () => {},
    },
  })
  await inst.iniciar()
  const base = `http://127.0.0.1:${inst.porta}`
  const r = await fetch(`${base}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: ws }) })
  expect(r.status).toBe(200)
  const cadastrar = (corpo: Record<string, unknown>) =>
    fetch(`${base}/api/referencias`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: URL_CANAL, ...corpo }) })
  const obter = async (id: string) => ((await (await fetch(`${base}/api/referencias/${id}`)).json()) as RespostaReferencia).referencia
  async function esperar_fim_da_listagem(id: string) {
    for (let i = 0; i < 100; i++) {
      const ref = await obter(id)
      if (ref.estado !== 'listando') return ref
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    throw new Error('a listagem não terminou')
  }
  return { cadastrar, obter, esperar_fim_da_listagem }
}

const jobs_de_estudo = () => listar_jobs(inst!.banco).filter((j) => j.nome === 'estudar_video')

function ficha(): FichaVideo {
  return {
    medidos: { duracao_s: 600, planos: 30, duracao_media_plano_s: 2, cortes_por_minuto: 3, palavras_por_minuto: 150, idioma: 'pt', lufs: -14, silencio_percentual: 5, trilha_percentual: 20 },
    descritos: { estilo_visual: 'animação', personagem_fixo: true, texto_na_tela: 'nenhum', paleta: 'azul', estrutura: 'gancho', gancho: null, primeira_virada: null, tom: 'sério', transicoes: 'cortes' },
    fala_medida: true, licoes: ['l1'], como_reproduzir: 'x', quadros: [],
  }
}

describe('POST /api/referencias com estudar: true', () => {
  it('canal novo: ao fim da listagem, 5 jobs estudar_video (um por pré-selecionado) e a referência em estudando', async () => {
    const { cadastrar, esperar_fim_da_listagem } = await subir()
    const res = await cadastrar({ estudar: true })
    expect(res.status).toBe(201)
    const { referencia } = (await res.json()) as RespostaReferencia
    expect(referencia.estado).toBe('listando')
    const pronta = await esperar_fim_da_listagem(referencia.id)
    expect(pronta.estado).toBe('estudando')
    const selecionados = pronta.videos.filter((v) => v.selecionado).map((v) => v.video_id).sort()
    expect(selecionados).toHaveLength(5)
    const jobs = jobs_de_estudo()
    expect(jobs).toHaveLength(5)
    expect(jobs.map((j) => (JSON.parse(j.parametros!) as { video_id: string }).video_id).sort()).toEqual(selecionados)
    expect(jobs.every((j) => j.referencia?.startsWith(`video:${referencia.id}:`) && j.prioridade === 'batch')).toBe(true)
  })

  it('sem estudar: nada é enfileirado (comportamento de antes)', async () => {
    const { cadastrar, esperar_fim_da_listagem } = await subir()
    const { referencia } = (await (await cadastrar({})).json()) as RespostaReferencia
    expect((await esperar_fim_da_listagem(referencia.id)).estado).toBe('pronta')
    expect(jobs_de_estudo()).toHaveLength(0)
  })

  it('referência já estudada (5 fichas): devolve a existente e não enfileira nada', async () => {
    const { cadastrar, esperar_fim_da_listagem } = await subir()
    const { referencia } = (await (await cadastrar({})).json()) as RespostaReferencia
    const pronta = await esperar_fim_da_listagem(referencia.id)
    const refs = criar_referencias({ banco: inst!.banco })
    for (const v of pronta.videos.filter((x) => x.selecionado)) refs.gravar_ficha_video(referencia.id, v.video_id, ficha())
    const res = await cadastrar({ estudar: true })
    expect(res.status).toBe(200)
    expect(((await res.json()) as RespostaReferencia).referencia.id).toBe(referencia.id)
    expect(jobs_de_estudo()).toHaveLength(0)
  })

  it('referência existente só estuda o que falta, sem trocar a seleção', async () => {
    const { cadastrar, esperar_fim_da_listagem, obter } = await subir()
    const { referencia } = (await (await cadastrar({})).json()) as RespostaReferencia
    const pronta = await esperar_fim_da_listagem(referencia.id)
    const selecionados = pronta.videos.filter((v) => v.selecionado).map((v) => v.video_id)
    const refs = criar_referencias({ banco: inst!.banco })
    for (const id of selecionados.slice(0, 3)) refs.gravar_ficha_video(referencia.id, id, ficha())
    const res = await cadastrar({ estudar: true })
    expect(res.status).toBe(200)
    const faltantes = jobs_de_estudo().map((j) => (JSON.parse(j.parametros!) as { video_id: string }).video_id).sort()
    expect(faltantes).toEqual(selecionados.slice(3).sort())
    const depois = await obter(referencia.id)
    expect(depois.estado).toBe('estudando')
    expect(depois.videos.filter((v) => v.selecionado).map((v) => v.video_id)).toEqual(selecionados)
  })

  it('listagem com erro: a referência fica em erro com a mensagem e nenhum job é enfileirado', async () => {
    listagem_falha = true
    const { cadastrar, esperar_fim_da_listagem } = await subir()
    const { referencia } = (await (await cadastrar({ estudar: true })).json()) as RespostaReferencia
    const falhou = await esperar_fim_da_listagem(referencia.id)
    expect(falhou).toMatchObject({ estado: 'erro', erro: 'O YouTube recusou o download.' })
    expect(jobs_de_estudo()).toHaveLength(0)
  })

  it('referência existente sem a ferramenta de download: 409 e nada enfileirado', async () => {
    const { cadastrar, esperar_fim_da_listagem } = await subir()
    const { referencia } = (await (await cadastrar({})).json()) as RespostaReferencia
    await esperar_fim_da_listagem(referencia.id)
    ferramenta_pronta = false
    const res = await cadastrar({ estudar: true })
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toBe('Instale a ferramenta de download de vídeos em Sistema.')
    expect(jobs_de_estudo()).toHaveLength(0)
  })
})
