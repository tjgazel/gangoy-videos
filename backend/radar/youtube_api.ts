// descobrir-canais · 2.3 · Cliente mínimo da YouTube Data API v3 (design D2 e D4): só as 4 leituras
// do radar. `fetch` injetável. A chave vai no cabeçalho `X-Goog-Api-Key` (a confirmar com a chave
// real; senão, parâmetro `key`) e nunca entra em mensagem de erro nem em log: as mensagens são fixas.
// O consumo de cada resposta (inclusive a de erro) é somado e repassado a `ao_consumir`.
// Os custos por chamada ficam em `cota.ts`.
import { ErroOperacional } from '../nucleo/erros'
import type { CustoBusca, IdiomaRadar } from '../../compartilhado/contratos/radar'
import { CUSTO_CHANNELS_LIST, CUSTO_PLAYLIST_ITEMS_LIST, CUSTO_SEARCH_LIST, CUSTO_VIDEOS_LIST } from './cota'

const BASE = 'https://www.googleapis.com/youtube/v3'
export const TAMANHO_LOTE = 50 // ids por chamada em channels.list e videos.list (a confirmar)
const RESULTADOS_BUSCA = 50 // maxResults de search.list (a confirmar)
export const ITENS_UPLOADS = 15
const REGIAO: Record<IdiomaRadar, string> = { pt: 'BR', en: 'US' }
const ID_CANAL_TESTE = 'UC_x5XG1OV2P6uZZ5FSM9Ttw'

export type MotivoErroYoutube = 'chave_invalida' | 'api_desativada' | 'cota' | 'rede' | 'outro'

export const MSG_SEM_CHAVE = 'Cadastre a API key do YouTube em Configurações.'

export class ErroYoutubeApi extends ErroOperacional {
  readonly motivo: MotivoErroYoutube

  constructor(motivo: MotivoErroYoutube, mensagem: string, sugestao: string, status: number) {
    super(mensagem, sugestao, status)
    this.name = 'ErroYoutubeApi'
    this.motivo = motivo
  }
}

export interface PedidoBuscaVideos {
  termo: string
  idioma: IdiomaRadar
  publicado_apos: string // ISO
}

export interface VideoAchado {
  video_id: string
  canal_yt_id: string
}

export interface CanalYoutube {
  id: string
  nome: string
  url: string
  pais: string | null
  inscritos: number | null // null quando o canal oculta
  views_total: number | null
  num_videos: number | null
  criado_em: string | null // ISO
  uploads_playlist: string | null
}

export interface UploadYoutube {
  video_id: string
  titulo: string
  publicado_em: string | null
  thumbnail: string | null
}

export interface VideoYoutube {
  video_id: string
  duracao_s: number
  views: number | null
  // Código base do idioma do áudio (`pt`, `en`, `ru`…), de `defaultAudioLanguage` ou `defaultLanguage`; null se o canal não informa.
  idioma_audio: string | null
}

export interface DepsYoutubeApi {
  chave: string
  fetch?: typeof fetch
  ao_consumir?: (custo: CustoBusca) => void
}

type Json = Record<string, unknown>

const objeto = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {})
const lista = (v: unknown): Json[] => (Array.isArray(v) ? v.map(objeto) : [])
const texto = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

function numero(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

function iso(v: unknown): string | null {
  const t = texto(v)
  if (!t) return null
  const ms = Date.parse(t)
  return Number.isNaN(ms) ? null : new Date(ms).toISOString()
}

const RE_DURACAO = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

// Duração ISO 8601 do YouTube (`PT4M13S`, `P0D` para live) em segundos; ilegível vale 0.
export function duracao_iso_para_segundos(duracao: string): number {
  const m = RE_DURACAO.exec(duracao)
  if (!m) return 0
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0))
  return d * 86400 + h * 3600 + min * 60 + s
}

function em_lotes<T>(itens: T[], tamanho: number): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho))
  return lotes
}

// Motivos que o Google devolve em `error.errors[].reason` e em `error.details[].reason`.
function motivos_google(corpo: unknown): string[] {
  const erro = objeto(objeto(corpo).error)
  return [...lista(erro.errors), ...lista(erro.details)].map((e) => texto(e.reason)).filter((r): r is string => r !== null)
}

function erro_do_google(status: number, corpo: unknown): ErroYoutubeApi {
  const motivos = motivos_google(corpo)
  if (motivos.includes('keyInvalid') || motivos.includes('API_KEY_INVALID')) {
    return new ErroYoutubeApi(
      'chave_invalida',
      'A chave foi recusada pelo YouTube.',
      'Confira a API key em Configurações; o modal "Como conseguir as credenciais" mostra como criá-la.',
      502,
    )
  }
  if (motivos.includes('accessNotConfigured') || motivos.includes('SERVICE_DISABLED')) {
    return new ErroYoutubeApi(
      'api_desativada',
      'A YouTube Data API v3 não está ativada no projeto da chave.',
      'Ative a API no Google Cloud Console (o modal das credenciais mostra o caminho) e tente de novo.',
      502,
    )
  }
  if (motivos.includes('quotaExceeded') || motivos.includes('dailyLimitExceeded')) {
    return new ErroYoutubeApi(
      'cota',
      'A cota diária do YouTube acabou.',
      'Tente depois da meia-noite do Pacífico ou use a busca sem a API.',
      502,
    )
  }
  return new ErroYoutubeApi(
    'outro',
    `O YouTube respondeu com erro (${status}).`,
    'Tente de novo mais tarde ou use a busca sem a API.',
    502,
  )
}

const erro_rede = (): ErroYoutubeApi =>
  new ErroYoutubeApi(
    'rede',
    'Não foi possível falar com o YouTube.',
    'Confira a conexão com a internet e tente de novo.',
    502,
  )

export function criar_youtube_api(deps: DepsYoutubeApi) {
  const buscar = deps.fetch ?? fetch
  const total: CustoBusca = { buscas: 0, unidades: 0 }

  function consumir(custo: CustoBusca): void {
    total.buscas += custo.buscas
    total.unidades += custo.unidades
    deps.ao_consumir?.({ ...custo })
  }

  async function ler(metodo: string, parametros: Record<string, string>, custo: CustoBusca): Promise<Json> {
    const url = `${BASE}/${metodo}?${new URLSearchParams(parametros).toString()}`
    let resposta: Response
    try {
      resposta = await buscar(url, { headers: { 'X-Goog-Api-Key': deps.chave } })
    } catch {
      // Não repassa a causa: a mensagem do fetch pode trazer a URL.
      throw erro_rede()
    }
    consumir(custo)
    let corpo: unknown = null
    try {
      corpo = await resposta.json()
    } catch {
      corpo = null
    }
    if (!resposta.ok) throw erro_do_google(resposta.status, corpo)
    return objeto(corpo)
  }

  async function buscar_videos(pedido: PedidoBuscaVideos): Promise<VideoAchado[]> {
    const corpo = await ler('search', {
      part: 'snippet',
      type: 'video',
      order: 'viewCount',
      q: pedido.termo,
      maxResults: String(RESULTADOS_BUSCA),
      publishedAfter: pedido.publicado_apos,
      relevanceLanguage: pedido.idioma,
      regionCode: REGIAO[pedido.idioma],
      videoDuration: 'medium',
    }, CUSTO_SEARCH_LIST)
    const achados: VideoAchado[] = []
    for (const item of lista(corpo.items)) {
      const video_id = texto(objeto(item.id).videoId)
      const canal_yt_id = texto(objeto(item.snippet).channelId)
      if (video_id && canal_yt_id) achados.push({ video_id, canal_yt_id })
    }
    return achados
  }

  async function ler_canais(ids: string[]): Promise<CanalYoutube[]> {
    const canais: CanalYoutube[] = []
    for (const lote of em_lotes(ids, TAMANHO_LOTE)) {
      const corpo = await ler('channels', { part: 'snippet,statistics,contentDetails', id: lote.join(',') }, CUSTO_CHANNELS_LIST)
      for (const item of lista(corpo.items)) {
        const id = texto(item.id)
        if (!id) continue
        const snippet = objeto(item.snippet)
        const estatisticas = objeto(item.statistics)
        canais.push({
          id,
          nome: texto(snippet.title) ?? id,
          url: `https://www.youtube.com/channel/${id}`,
          pais: texto(snippet.country),
          inscritos: estatisticas.hiddenSubscriberCount === true ? null : numero(estatisticas.subscriberCount),
          views_total: numero(estatisticas.viewCount),
          num_videos: numero(estatisticas.videoCount),
          criado_em: iso(snippet.publishedAt),
          uploads_playlist: texto(objeto(objeto(item.contentDetails).relatedPlaylists).uploads),
        })
      }
    }
    return canais
  }

  async function ler_uploads(playlist_id: string): Promise<UploadYoutube[]> {
    const corpo = await ler('playlistItems', {
      part: 'snippet,contentDetails',
      playlistId: playlist_id,
      maxResults: String(ITENS_UPLOADS),
    }, CUSTO_PLAYLIST_ITEMS_LIST)
    const itens: UploadYoutube[] = []
    for (const item of lista(corpo.items)) {
      const snippet = objeto(item.snippet)
      const video_id = texto(objeto(item.contentDetails).videoId)
      if (!video_id) continue
      itens.push({
        video_id,
        titulo: texto(snippet.title) ?? video_id,
        publicado_em: iso(snippet.publishedAt),
        thumbnail: texto(objeto(objeto(snippet.thumbnails).medium).url),
      })
    }
    return itens
  }

  // `pt-BR` vira `pt`; o YouTube manda o código BCP-47 que o dono do canal escolheu.
  const idioma_base = (codigo: string | null): string | null => (codigo ? codigo.toLowerCase().split('-')[0] : null)

  async function ler_videos(ids: string[]): Promise<VideoYoutube[]> {
    const videos: VideoYoutube[] = []
    for (const lote of em_lotes(ids, TAMANHO_LOTE)) {
      const corpo = await ler('videos', { part: 'snippet,contentDetails,statistics', id: lote.join(',') }, CUSTO_VIDEOS_LIST)
      for (const item of lista(corpo.items)) {
        const video_id = texto(item.id)
        if (!video_id) continue
        videos.push({
          video_id,
          duracao_s: duracao_iso_para_segundos(texto(objeto(item.contentDetails).duration) ?? ''),
          views: numero(objeto(item.statistics).viewCount),
          idioma_audio: idioma_base(texto(objeto(item.snippet).defaultAudioLanguage) ?? texto(objeto(item.snippet).defaultLanguage)),
        })
      }
    }
    return videos
  }

  // Leitura de 1 unidade só para provar que a chave e a API funcionam.
  async function testar_chave(): Promise<void> {
    await ler('channels', { part: 'id', id: ID_CANAL_TESTE }, CUSTO_CHANNELS_LIST)
  }

  return { buscar_videos, ler_canais, ler_uploads, ler_videos, testar_chave, consumo: (): CustoBusca => ({ ...total }) }
}

export type YoutubeApi = ReturnType<typeof criar_youtube_api>
