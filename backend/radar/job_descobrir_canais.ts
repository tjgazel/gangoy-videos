// descobrir-canais · 4.2 e 4.3 · Job `descobrir_canais` (design D2, D5 e D8; spec radar-nichos:
// "Coleta pela YouTube Data API" e "Busca sem API pelo yt-dlp"). A busca já nasce criada pela rota
// (`criar_busca`, com a fonte escolhida e uma cópia dos termos); o job só a executa: coleta os canais
// pela API ou pelo yt-dlp, pontua, grava os candidatos e fecha a busca com o painel. Um candidato é
// gravado assim que está completo, então um erro no meio (cota, rede) mantém os já gravados.
// Enfileirar a triagem depois da coleta é do encadeamento (tarefa 4.6).
import type { DatabaseSync } from 'node:sqlite'
import { IDIOMAS_RADAR, type IdiomaRadar, type Tema, type VideoAmostra } from '../../compartilhado/contratos/radar'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { nome_chave } from '../canais/canais'
import { ErroOperacional } from '../nucleo/erros'
import { canais_distintos, DURACAO_MAX_SHORT_S, type ItemVideo, type YoutubeDownload } from '../referencias/youtube_download'
import type { RepoProvedores } from '../provedores/provedores'
import { CANAIS_POR_BUSCA, CANAIS_POR_LOTE_VIDEOS, criar_cota, type Cota } from './cota'
import { calcular_painel } from './painel_nicho'
import { calcular_nota } from './pontuacao'
import { criar_radar, type DadosCandidato, type Radar } from './radar'
import { criar_youtube_api, ErroYoutubeApi, MSG_SEM_CHAVE, type CanalYoutube, type UploadYoutube, type VideoYoutube, type YoutubeApi } from './youtube_api'

export const NOME_JOB_DESCOBRIR_CANAIS = 'descobrir_canais'

const DIAS_BUSCA = 90
const MS_DIA = 86_400_000
const VIDEOS_NA_AMOSTRA = 10
const DURACAO_MIN_AMOSTRA_S = 180 // na API; no yt-dlp só os shorts (até 60 s) saem
const RESULTADOS_YTDLP = 30
// Cada canal custa uma listagem e até VIDEOS_NA_AMOSTRA consultas ao yt-dlp: 5 por termo mantém a busca em minutos.
const CANAIS_POR_BUSCA_YTDLP = 5
// Canais por chamada de `videos.list`: os ids dos envios de cada um (15) cabem no lote de 50.

const ETAPA_BUSCA = 'Buscando vídeos'
const ETAPA_CANAIS = 'Lendo os canais'
const ETAPA_VIDEOS = 'Lendo os vídeos dos canais'
const ETAPA_PAINEL = 'Montando o painel'

export interface ParametrosDescobrirCanais {
  busca_id: string
}

type ApiColeta = Pick<YoutubeApi, 'buscar_videos' | 'ler_canais' | 'ler_uploads' | 'ler_videos' | 'consumo'>

export interface DepsDescobrirCanais {
  radar: Pick<Radar, 'obter_busca' | 'obter_tema' | 'gravar_candidato' | 'listar_candidatos' | 'concluir_busca'>
  // Só é chamada quando a fonte da busca é a API (a chave é lida nesse momento).
  api: () => ApiColeta | Promise<ApiColeta>
  cota: Pick<Cota, 'marcar_esgotada'>
  youtube: Pick<YoutubeDownload, 'buscar_videos' | 'listar_canal'>
  agora: () => number
}

// O que a coleta sabe de um canal; a nota e a marca "parcial" vêm do cálculo, na gravação.
type CanalColetado = Omit<DadosCandidato, 'nota' | 'componentes' | 'parcial'>
type Reportar = (progresso: number, etapa?: string | null) => void

interface Coleta {
  tema: Tema
  busca_id: string
  signal: AbortSignal
  reportar: Reportar
  agora: number
  gravar: (canal: CanalColetado) => void
}

function ler_parametros(parametros: unknown): ParametrosDescobrirCanais {
  const p = parametros as Partial<ParametrosDescobrirCanais> | null
  if (typeof p?.busca_id !== 'string' || !p.busca_id) {
    throw new ErroOperacional('O job de descoberta não indicou a busca.', 'Peça a busca de novo na tela Radar.')
  }
  return { busca_id: p.busca_id }
}

const miniatura = (video_id: string): string => `https://i.ytimg.com/vi/${video_id}/mqdefault.jpg`

// Pares (idioma, termo) da busca, na ordem dos idiomas do contrato.
function termos_da_busca(termos: Tema['termos']): { idioma: IdiomaRadar; termo: string }[] {
  return IDIOMAS_RADAR.flatMap((idioma) => (termos[idioma] ?? []).map((termo) => ({ idioma, termo })))
}

function montar_amostra_api(uploads: UploadYoutube[], detalhes: Map<string, VideoYoutube>): VideoAmostra[] {
  const amostra: VideoAmostra[] = []
  for (const u of uploads) {
    const d = detalhes.get(u.video_id)
    if (!d || d.duracao_s < DURACAO_MIN_AMOSTRA_S) continue // lives (P0D) e vídeos curtos saem
    amostra.push({ video_id: u.video_id, titulo: u.titulo, views: d.views, publicado_em: u.publicado_em, duracao_s: d.duracao_s, thumbnail: u.thumbnail })
  }
  return amostra.slice(0, VIDEOS_NA_AMOSTRA) // `playlistItems` já vem do mais novo para o mais antigo
}

// A busca só manda uma dica de idioma: o canal fica de fora quando a maioria dos vídeos que informam o idioma do
// áudio fala outra língua. Sem nenhum vídeo informando, o canal fica.
function fala_outro_idioma(uploads: UploadYoutube[], detalhes: Map<string, VideoYoutube>, idioma: IdiomaRadar): boolean {
  const conhecidos = uploads.flatMap((u) => {
    const i = detalhes.get(u.video_id)?.idioma_audio
    return i ? [i] : []
  })
  if (conhecidos.length === 0) return false
  return conhecidos.filter((i) => i === idioma).length * 2 < conhecidos.length
}

function dados_do_canal(c: CanalYoutube, idioma: IdiomaRadar, amostra: VideoAmostra[]): CanalColetado {
  return {
    canal_yt_id: c.id, nome: c.nome, url: c.url, idioma, pais: c.pais, inscritos: c.inscritos, views_total: c.views_total,
    num_videos: c.num_videos, criado_no_youtube: c.criado_em, amostra,
  }
}

async function coletar_pela_api(api: ApiColeta, c: Coleta, excluido: (nome: string) => boolean): Promise<void> {
  const { reportar, signal } = c
  const pedidos = termos_da_busca(c.tema.termos)
  const publicado_apos = new Date(c.agora - DIAS_BUSCA * MS_DIA).toISOString()
  const idioma_do_canal = new Map<string, IdiomaRadar>()

  reportar(5, ETAPA_BUSCA)
  for (const [i, { idioma, termo }] of pedidos.entries()) {
    signal.throwIfAborted()
    const achados = await api.buscar_videos({ termo, idioma, publicado_apos })
    const novos = [...new Set(achados.map((a) => a.canal_yt_id))].filter((id) => !idioma_do_canal.has(id)).slice(0, CANAIS_POR_BUSCA)
    for (const id of novos) idioma_do_canal.set(id, idioma)
    reportar(5 + (25 * (i + 1)) / pedidos.length, ETAPA_BUSCA)
  }

  reportar(35, ETAPA_CANAIS)
  signal.throwIfAborted()
  const canais = (await api.ler_canais([...idioma_do_canal.keys()])).filter((canal) => !excluido(canal.nome))

  for (let inicio = 0; inicio < canais.length; inicio += CANAIS_POR_LOTE_VIDEOS) {
    const grupo = canais.slice(inicio, inicio + CANAIS_POR_LOTE_VIDEOS)
    const uploads = new Map<string, UploadYoutube[]>()
    for (const canal of grupo) {
      signal.throwIfAborted()
      uploads.set(canal.id, canal.uploads_playlist ? await api.ler_uploads(canal.uploads_playlist) : [])
    }
    signal.throwIfAborted()
    const ids = [...uploads.values()].flatMap((lista) => lista.map((u) => u.video_id))
    const detalhes = new Map((ids.length > 0 ? await api.ler_videos(ids) : []).map((v) => [v.video_id, v]))
    for (const canal of grupo) {
      const idioma = idioma_do_canal.get(canal.id)!
      if (fala_outro_idioma(uploads.get(canal.id)!, detalhes, idioma)) continue
      c.gravar(dados_do_canal(canal, idioma, montar_amostra_api(uploads.get(canal.id)!, detalhes)))
    }
    reportar(40 + (50 * (inicio + grupo.length)) / canais.length, ETAPA_VIDEOS)
  }
}

function amostra_ytdlp(itens: ItemVideo[]): VideoAmostra[] {
  return itens
    .filter((i) => i.duracao_s > DURACAO_MAX_SHORT_S)
    .slice(0, VIDEOS_NA_AMOSTRA)
    .map((i) => ({ video_id: i.id, titulo: i.titulo, views: i.views, publicado_em: i.publicado_em, duracao_s: i.duracao_s, thumbnail: miniatura(i.id) }))
}

async function coletar_pelo_ytdlp(youtube: DepsDescobrirCanais['youtube'], c: Coleta, excluido: (nome: string) => boolean): Promise<void> {
  const { reportar, signal } = c
  const pedidos = termos_da_busca(c.tema.termos)
  const vistos = new Set<string>()
  const achados: { canal: ReturnType<typeof canais_distintos>[number]; idioma: IdiomaRadar }[] = []

  reportar(5, ETAPA_BUSCA)
  for (const [i, { idioma, termo }] of pedidos.entries()) {
    signal.throwIfAborted()
    const novos = canais_distintos(await youtube.buscar_videos(termo, RESULTADOS_YTDLP)).filter((canal) => !vistos.has(canal.canal_yt_id) && !excluido(canal.nome)).slice(0, CANAIS_POR_BUSCA_YTDLP)
    for (const canal of novos) {
      vistos.add(canal.canal_yt_id)
      achados.push({ canal, idioma })
    }
    reportar(5 + (25 * (i + 1)) / pedidos.length, ETAPA_BUSCA)
  }

  for (const [i, { canal, idioma }] of achados.entries()) {
    signal.throwIfAborted()
    let itens: ItemVideo[] = []
    try {
      itens = await youtube.listar_canal(canal.url, undefined, VIDEOS_NA_AMOSTRA)
    } catch (erro) {
      // Um canal que o yt-dlp não lista fica como candidato sem amostra (dados parciais), sem derrubar a busca.
      if (signal.aborted) throw erro
    }
    c.gravar({
      canal_yt_id: canal.canal_yt_id, nome: canal.nome, url: canal.url, idioma, pais: null, inscritos: canal.inscritos, views_total: null,
      num_videos: null, criado_no_youtube: null, amostra: amostra_ytdlp(itens),
    })
    reportar(35 + (55 * (i + 1)) / achados.length, ETAPA_CANAIS)
  }
}

// Chave resolvida pelo repositório de provedores (banco, depois ambiente); sem chave ou ilegível, null.
export async function ler_chave_youtube(provedores: Pick<RepoProvedores, 'valor'>): Promise<string | null> {
  const { valor } = await provedores.valor('youtube', 'api_key')
  return typeof valor === 'string' && valor !== '' ? valor : null
}

// Chave lida do repositório de provedores a cada busca pela API; o yt-dlp só é montado quando usado.
export function deps_descobrir_canais_padrao(o: {
  banco: DatabaseSync
  resolver_workspace: () => string
  provedores: Pick<RepoProvedores, 'valor'>
  youtube: () => Pick<YoutubeDownload, 'buscar_videos' | 'listar_canal'>
  fetch?: typeof fetch
  agora?: () => number
}): DepsDescobrirCanais {
  const cota = criar_cota({ banco: o.banco, agora: o.agora })
  return {
    radar: criar_radar({ banco: o.banco, resolver_workspace: o.resolver_workspace }),
    api: async () => {
      const chave = await ler_chave_youtube(o.provedores)
      if (!chave) throw new ErroOperacional(MSG_SEM_CHAVE, 'Salve a chave em Configurações ou use a busca sem a API.', 409)
      return criar_youtube_api({ chave, fetch: o.fetch, ao_consumir: (c) => cota.registrar(c) })
    },
    cota,
    youtube: {
      buscar_videos: (termo, n) => o.youtube().buscar_videos(termo, n),
      listar_canal: (url, ao_nome, limite) => o.youtube().listar_canal(url, ao_nome, limite),
    },
    agora: o.agora ?? Date.now,
  }
}

export function criar_manipulador_descobrir_canais(deps: DepsDescobrirCanais): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { busca_id } = ler_parametros(parametros)
    const busca = deps.radar.obter_busca(busca_id)
    const tema = busca ? deps.radar.obter_tema(busca.tema_id) : null
    if (!busca || !tema) throw new ErroOperacional('A busca não existe mais.', 'Peça a busca de novo na tela Radar.')

    const exclusoes = tema.exclusoes.map(nome_chave)
    const excluido = (...textos: string[]): boolean => textos.map(nome_chave).some((t) => exclusoes.some((e) => t.includes(e)))
    const agora = deps.agora()
    const coleta: Coleta = {
      tema: { ...tema, termos: busca.termos }, busca_id, signal, reportar, agora,
      gravar(canal) {
        if (excluido(canal.nome, ...canal.amostra.map((v) => v.titulo))) return
        const { nota, componentes, parcial } = calcular_nota(canal, agora)
        deps.radar.gravar_candidato(tema.id, busca_id, { ...canal, nota, componentes, parcial })
      },
    }

    let api: ApiColeta | null = null
    try {
      if (busca.fonte === 'api') {
        api = await deps.api()
        await coletar_pela_api(api, coleta, excluido)
      } else {
        await coletar_pelo_ytdlp(deps.youtube, coleta, excluido)
      }
      reportar(95, ETAPA_PAINEL)
      deps.radar.concluir_busca(busca_id, {
        estado: 'concluida',
        custo_real: api?.consumo() ?? null,
        painel: calcular_painel(deps.radar.listar_candidatos(tema.id), tema.idiomas, agora),
      })
    } catch (erro) {
      if (erro instanceof ErroYoutubeApi && erro.motivo === 'cota') deps.cota.marcar_esgotada()
      const mensagem = signal.aborted
        ? 'A busca de canais foi cancelada.'
        : erro instanceof ErroOperacional
          ? erro.message
          : `A busca de canais falhou: ${erro instanceof Error ? erro.message : String(erro)}`
      deps.radar.concluir_busca(busca_id, { estado: 'erro', erro: mensagem, custo_real: api?.consumo() ?? null, painel: null })
      throw erro
    }
  }
}
