// estudar-referencias · 3.3 · Rotas das referências (spec estudo-referencias: "Cadastro da referência",
// "Seleção dos vídeos do canal", "Estudo de um vídeo", "Ferramenta de download" e "Tela Referências").
// Contrato em `compartilhado/contratos/referencias.ts`. Design D2 (listagem), D8 (dados e quadros) e
// D10 (arquivo local: corpo cru de até 4 GB, transmitido em stream para `tmp/`, sem buffer na memória).
import { createWriteStream, existsSync, mkdirSync, rmSync } from 'node:fs'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express, Request, Response } from 'express'
import { ErroOperacional } from '../modulos/erros'
import type { FuncaoSondar } from '../modulos/executar_ffmpeg'
import type { ExecutorJobs } from '../modulos/executor_jobs'
import { listar_jobs } from '../modulos/fila_jobs'
import type { SondaDownload } from '../modulos/instalar_download'
import { criar_referencias, type Referencias } from '../modulos/referencias'
import { MSG_URL_INVALIDA, normalizar_url_youtube, type YoutubeDownload } from '../modulos/youtube_download'
import type { RespostaListaReferencias, RespostaReferencia } from '../../compartilhado/contratos/referencias'

export const MSG_FERRAMENTA_DOWNLOAD = 'Instale a ferramenta de download de vídeos em Sistema.'
export const LIMITE_ARQUIVO = 4 * 1024 ** 3 // 4 GB
export const EXTENSOES_VIDEO = ['.mp4', '.mkv', '.webm', '.mov']
const NOME_JOB_ESTUDAR = 'estudar_video'
const RE_QUADRO = /^quadro_\d{3}\.jpg$/

export interface ContextoRotasReferencias {
  banco: DatabaseSync
  resolver_workspace: () => string
  executor: Pick<ExecutorJobs, 'enfileirar'>
  sondar_download: () => Promise<SondaDownload>
  youtube: () => Pick<YoutubeDownload, 'listar_canal' | 'obter_video'>
  // Duração do arquivo local (ffprobe); sem ela (ou se falhar), 0.
  sondar_duracao?: FuncaoSondar | null
  limite_arquivo?: number // padrão: 4 GB
}

const erro_ferramenta = () => new ErroOperacional(MSG_FERRAMENTA_DOWNLOAD, 'Abra Sistema e instale o download de vídeos.', 409)
const nao_encontrada = () => new ErroOperacional('Referência não encontrada.', 'Atualize a lista de referências.', 404)
const msg_erro = (e: unknown, padrao: string): string =>
  e instanceof ErroOperacional ? e.mensagem : e instanceof Error && e.message ? e.message : padrao

// Segmento de caminho seguro: sem barras, sem `..`, sem caracteres de controle.
const segmento_seguro = (s: string): boolean =>
  s.length > 0 && s !== '.' && s !== '..' && !/[\\/\u0000-\u001f]/.test(s) && !s.includes('..')

export function registrar_rotas_referencias(app: Express, ctx: ContextoRotasReferencias): void {
  const refs = (): Referencias => criar_referencias({ banco: ctx.banco })
  const pasta_ref = (id: string): string => path.join(ctx.resolver_workspace(), 'referencias', id)
  const download_pronto = async (): Promise<boolean> => {
    try { return (await ctx.sondar_download()).estado === 'pronto' } catch { return false }
  }
  const exigir = (id: string) => refs().obter(id) ?? (() => { throw nao_encontrada() })()

  // Listagem em segundo plano (a resposta 201 já saiu): erro vira estado `erro` com a mensagem.
  function listar_em_segundo_plano(id: string, tipo: 'canal' | 'video', url: string): void {
    void (async () => {
      const r = refs()
      try {
        const yt = ctx.youtube()
        if (tipo === 'canal') {
          const achado = { nome: '' }
          const itens = await yt.listar_canal(url, (n) => { achado.nome = n })
          if (achado.nome) r.definir_nome(id, achado.nome)
          r.gravar_videos(id, itens)
        } else {
          const item = await yt.obter_video(url)
          r.definir_nome(id, item.titulo)
          r.gravar_videos(id, [item])
        }
      } catch (e: unknown) {
        try { r.definir_estado(id, 'erro', msg_erro(e, 'Não foi possível listar os vídeos.')) } catch { /* referência apagada */ }
      }
    })()
  }

  app.get('/api/referencias', (_req, res) => {
    const corpo: RespostaListaReferencias = { referencias: refs().listar() }
    res.json(corpo)
  })

  app.get('/api/referencias/:id', (req, res) => {
    const corpo: RespostaReferencia = { referencia: exigir(req.params.id) }
    res.json(corpo)
  })

  app.post('/api/referencias', async (req, res) => {
    const url = typeof req.body?.url === 'string' ? req.body.url : ''
    const n = normalizar_url_youtube(url)
    if (!n) throw new ErroOperacional(MSG_URL_INVALIDA, 'Cole o link de um canal (/@nome) ou de um vídeo.', 400)
    const r = refs()
    const existente = r.obter_por_url(n.url)
    if (existente) {
      const corpo: RespostaReferencia = { referencia: existente }
      res.status(200).json(corpo)
      return
    }
    if (!(await download_pronto())) throw erro_ferramenta()
    const ref = r.criar({ tipo: n.tipo, url: n.url, nome: n.url })
    const corpo: RespostaReferencia = { referencia: ref }
    res.status(201).json(corpo)
    listar_em_segundo_plano(ref.id, n.tipo, n.url)
  })

  // Arquivo local: corpo cru transmitido em stream para `<ws>/referencias/<id>/tmp/<video>/<nome>`.
  // O limite vale pelo Content-Length (antes de ler) e pela contagem dos bytes recebidos.
  app.post('/api/referencias/arquivo', async (req: Request, res: Response) => {
    const limite = ctx.limite_arquivo ?? LIMITE_ARQUIVO
    const nome = typeof req.query.nome === 'string' ? req.query.nome.trim() : ''
    const ext = path.extname(nome).toLowerCase()
    if (!nome || !segmento_seguro(nome) || !EXTENSOES_VIDEO.includes(ext)) {
      req.resume()
      throw new ErroOperacional('Envie um vídeo .mp4, .mkv, .webm ou .mov.', 'Escolha outro arquivo de vídeo.', 400)
    }
    const erro_grande = () => new ErroOperacional('O vídeo passa de 4 GB.', 'Envie um vídeo menor ou corte o trecho que quer estudar.', 413)
    const declarado = Number(req.headers['content-length'])
    if (Number.isFinite(declarado) && declarado > limite) {
      res.set('Connection', 'close')
      throw erro_grande()
    }
    const video_id = nome.replace(/[^\p{L}\p{N}._ -]/gu, '_')
    const r = refs()
    const ref = r.criar({ tipo: 'arquivo', url: null, nome })
    const pasta = path.join(pasta_ref(ref.id), 'tmp', video_id)
    const destino = path.join(pasta, nome)
    let recebidos = 0
    let excedeu = false
    // Conta os bytes; passou do limite, descarta o resto (o corpo é drenado e a resposta sai inteira).
    const contador = new Transform({
      transform(pedaco: Buffer, _enc, feito) {
        recebidos += pedaco.length
        if (recebidos > limite) excedeu = true
        feito(null, excedeu ? undefined : pedaco)
      },
    })
    try {
      mkdirSync(pasta, { recursive: true })
      await pipeline(req, contador, createWriteStream(destino))
      if (excedeu) throw erro_grande()
      if (recebidos === 0) throw new ErroOperacional('O arquivo de vídeo veio vazio.', 'Escolha o arquivo de novo.', 400)
    } catch (e: unknown) {
      r.excluir(ref.id)
      rmSync(pasta_ref(ref.id), { recursive: true, force: true })
      if (e instanceof ErroOperacional) throw e
      throw new ErroOperacional('O envio do vídeo foi interrompido.', 'Envie o arquivo de novo.', 400)
    }
    let duracao = 0
    try { duracao = Math.max(0, Math.round((await ctx.sondar_duracao?.(destino)) ?? 0)) } catch { duracao = 0 }
    const pronta = r.gravar_videos(ref.id, [{ id: video_id, titulo: nome, duracao_s: duracao, views: null, publicado_em: null }])
    const corpo: RespostaReferencia = { referencia: pronta }
    res.status(201).json(corpo)
  })

  app.put('/api/referencias/:id/selecao', (req, res) => {
    exigir(req.params.id)
    const ids = Array.isArray(req.body?.video_ids) ? (req.body.video_ids as unknown[]).map(String) : []
    const corpo: RespostaReferencia = { referencia: refs().definir_selecao(req.params.id, ids) }
    res.json(corpo)
  })

  app.post('/api/referencias/:id/estudar', async (req, res) => {
    const ref = exigir(req.params.id)
    if (ref.estado === 'listando') {
      throw new ErroOperacional('A lista de vídeos ainda está carregando.', 'Espere a listagem terminar e estude de novo.', 409)
    }
    if (ref.tipo !== 'arquivo' && !(await download_pronto())) throw erro_ferramenta()
    const ativos = new Set(
      listar_jobs(ctx.banco)
        .filter((j) => j.nome === NOME_JOB_ESTUDAR && (j.status === 'pendente' || j.status === 'executando'))
        .map((j) => j.referencia),
    )
    let jobs = 0
    for (const v of ref.videos) {
      if (!v.selecionado || v.ficha) continue
      const referencia = `video:${ref.id}:${v.video_id}`
      if (ativos.has(referencia)) continue
      ctx.executor.enfileirar({
        nome: NOME_JOB_ESTUDAR,
        prioridade: 'batch',
        projeto_id: null,
        referencia,
        parametros: ref.tipo === 'arquivo'
          ? { referencia_id: ref.id, video_id: v.video_id, arquivo_local: v.titulo }
          : { referencia_id: ref.id, video_id: v.video_id },
      })
      jobs++
    }
    if (jobs > 0) refs().definir_estado(ref.id, 'estudando')
    res.json({ jobs })
  })

  app.delete('/api/referencias/:id', (req, res) => {
    exigir(req.params.id)
    refs().excluir(req.params.id)
    rmSync(pasta_ref(req.params.id), { recursive: true, force: true })
    res.status(204).end()
  })

  app.get('/api/referencias/:id/quadros/:video/:arquivo', (req, res) => {
    const { id, video, arquivo } = req.params
    const nao_achou = () => new ErroOperacional('Quadro não encontrado.', 'Estude o vídeo de novo para gerar os quadros.', 404)
    if (!segmento_seguro(id) || !segmento_seguro(video) || !RE_QUADRO.test(arquivo)) throw nao_achou()
    const caminho = path.join(pasta_ref(id), 'quadros', video, arquivo)
    if (!existsSync(caminho)) throw nao_achou()
    res.type('image/jpeg').sendFile(caminho)
  })
}
