// estudar-referencias 1.2 · Listagem e download do YouTube (design D1, D2, D3).
// - Roda `python ferramentas/download/rodar_ytdlp.py <args>`: o Python embutido ignora
//   PYTHONPATH (._pth), então o site vai em GANGOY_DOWNLOAD_SITE e o script o põe no sys.path.
// - Sempre sem config, sem cookies (nem de arquivo nem de navegador) e sem login; deno e
//   ffmpeg do app (`argumentos_base`).
// - Listagem rápida com `--flat-playlist -J <canal>/videos`; views/data faltando são
//   completadas com `--skip-download -J` por vídeo, até 60 (D2).
// - Falhas viram ErroOperacional em pt-BR (`traduzir_erro_ytdlp`). Ferramenta ausente é
//   checada por quem chama (instalar_download).
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { ErroOperacional } from '../nucleo/erros'
import type { CaminhosDownload } from '../ferramentas/instalar_download'
import type { FilhoProcesso, FuncaoSpawn } from '../voz/servico_tts'

export const MSG_URL_INVALIDA = 'Use o link de um canal ou de um vídeo do YouTube.'
export const MSG_RECUSA = 'O YouTube recusou o download. Tente mais tarde ou envie o arquivo do vídeo.'
export const MSG_INDISPONIVEL = 'Vídeo indisponível ou removido.'
export const MSG_FALHA = 'O download falhou.'
export const LIMITE_COMPLETAR = 60
const FORMATO_720 = 'bv*[height<=720]+ba/b[height<=720]'
const BASE = 'https://www.youtube.com'

export type UrlYoutube = { tipo: 'canal'; url: string } | { tipo: 'video'; id: string; url: string }

export interface ItemVideo {
  id: string
  titulo: string
  duracao_s: number
  views: number | null
  publicado_em: string | null
}

const RE_ID = /^[A-Za-z0-9_-]{11}$/
const HOSTS_YT = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])

const video = (id: string): UrlYoutube => ({ tipo: 'video', id, url: `${BASE}/watch?v=${id}` })

export function normalizar_url_youtube(url: string): UrlYoutube | null {
  const bruto = (url ?? '').trim()
  if (!bruto) return null
  let u: URL
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(bruto) ? bruto : `https://${bruto}`)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.toLowerCase()
  const partes = u.pathname.split('/').filter(Boolean)
  if (host === 'youtu.be') return partes[0] && RE_ID.test(partes[0]) ? video(partes[0]) : null
  if (!HOSTS_YT.has(host) || partes.length === 0) return null

  const [p0, p1] = partes
  if (p0 === 'watch') {
    const v = u.searchParams.get('v') ?? ''
    return RE_ID.test(v) ? video(v) : null
  }
  if (p0 === 'shorts' || p0 === 'live' || p0 === 'embed') return p1 && RE_ID.test(p1) ? video(p1) : null
  if (p0.startsWith('@') && p0.length > 1) return { tipo: 'canal', url: `${BASE}/${p0}` }
  if (p0 === 'channel' && p1 && /^UC[A-Za-z0-9_-]+$/.test(p1)) return { tipo: 'canal', url: `${BASE}/channel/${p1}` }
  if ((p0 === 'c' || p0 === 'user') && p1) return { tipo: 'canal', url: `${BASE}/${p0}/${p1}` }
  return null
}

export function argumentos_base(c: CaminhosDownload, ffmpeg: string): string[] {
  return [
    '--ignore-config', '--no-cookies-from-browser', '--no-cookies',
    '--js-runtimes', `deno:${c.deno}`, '--ffmpeg-location', ffmpeg,
  ]
}

// ---------- interpretação do JSON do yt-dlp (puro) ----------

const LIVES = new Set(['is_live', 'is_upcoming', 'was_live', 'post_live'])
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function data_iso(e: Record<string, unknown>): string | null {
  const ts = num(e.timestamp) ?? num(e.release_timestamp)
  if (ts !== null) return new Date(ts * 1000).toISOString()
  const d = typeof e.upload_date === 'string' ? e.upload_date : typeof e.release_date === 'string' ? e.release_date : ''
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(d)
  return m ? `${m[1]}-${m[2]}-${m[3]}T00:00:00.000Z` : null
}

// Um vídeo do JSON do yt-dlp → item; null se for live ou não tiver duração.
export function interpretar_item(e: unknown): ItemVideo | null {
  if (!e || typeof e !== 'object') return null
  const o = e as Record<string, unknown>
  const duracao = num(o.duration)
  if (typeof o.id !== 'string' || !o.id || !duracao || duracao <= 0) return null
  if (typeof o.live_status === 'string' && LIVES.has(o.live_status)) return null
  return {
    id: o.id,
    titulo: typeof o.title === 'string' ? o.title : o.id,
    duracao_s: duracao,
    views: num(o.view_count),
    publicado_em: data_iso(o),
  }
}

export function interpretar_listagem(json: unknown): ItemVideo[] {
  const entries = json && typeof json === 'object' ? (json as { entries?: unknown }).entries : undefined
  if (!Array.isArray(entries)) return []
  return entries.map(interpretar_item).filter((i): i is ItemVideo => i !== null)
}

// Título do canal no JSON da listagem: `channel`, `uploader` ou `title` (sem o sufixo " - Videos").
export function nome_canal(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null
  const o = json as Record<string, unknown>
  for (const campo of ['channel', 'uploader', 'title']) {
    const v = o[campo]
    if (typeof v === 'string' && v.trim()) return v.trim().replace(/\s+-\s+Videos$/i, '')
  }
  return null
}

// descobrir-canais · 2.5 · Resultado de `ytsearch`: o vídeo mais o canal dono (sem shorts nem lives).
export const DURACAO_MAX_SHORT_S = 60

export interface VideoBusca extends ItemVideo {
  canal_yt_id: string
  canal_nome: string
  canal_url: string
  inscritos: number | null
}

export interface CanalBusca {
  canal_yt_id: string
  nome: string
  url: string
  inscritos: number | null
}

function texto_nao_vazio(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

export function interpretar_busca(json: unknown): VideoBusca[] {
  const entries = json && typeof json === 'object' ? (json as { entries?: unknown }).entries : undefined
  if (!Array.isArray(entries)) return []
  const videos: VideoBusca[] = []
  for (const e of entries) {
    const item = interpretar_item(e)
    if (!item || item.duracao_s <= DURACAO_MAX_SHORT_S) continue
    const o = e as Record<string, unknown>
    if (typeof o.url === 'string' && o.url.includes('/shorts/')) continue
    const canal_yt_id = texto_nao_vazio(o.channel_id)
    if (!canal_yt_id) continue
    videos.push({
      ...item,
      canal_yt_id,
      canal_nome: texto_nao_vazio(o.channel) ?? texto_nao_vazio(o.uploader) ?? canal_yt_id,
      canal_url: texto_nao_vazio(o.channel_url) ?? `${BASE}/channel/${canal_yt_id}`,
      inscritos: num(o.channel_follower_count),
    })
  }
  return videos
}

// Um canal por id, na ordem em que aparece; os inscritos vêm do primeiro vídeo que os trouxer.
export function canais_distintos(videos: VideoBusca[]): CanalBusca[] {
  const canais = new Map<string, CanalBusca>()
  for (const v of videos) {
    const atual = canais.get(v.canal_yt_id)
    if (!atual) canais.set(v.canal_yt_id, { canal_yt_id: v.canal_yt_id, nome: v.canal_nome, url: v.canal_url, inscritos: v.inscritos })
    else atual.inscritos ??= v.inscritos
  }
  return [...canais.values()]
}

// ---------- erros ----------

const RE_RECUSA = /sign in to confirm|not a bot|http error 403|age[- ]restrict|confirm your age|inappropriate for some users|private video|video is private/i
const RE_INDISPONIVEL = /video unavailable|has been removed|no longer available|does not exist|account associated with this video has been terminated/i

export function traduzir_erro_ytdlp(stderr: string): string {
  const texto = stderr ?? ''
  if (RE_RECUSA.test(texto)) return MSG_RECUSA
  if (RE_INDISPONIVEL.test(texto)) return MSG_INDISPONIVEL
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const erro = [...linhas].reverse().find((l) => l.startsWith('ERROR:')) ?? linhas[linhas.length - 1]
  const util = erro?.replace(/^ERROR:\s*/, '').trim()
  return util ? `${MSG_FALHA} ${util}` : MSG_FALHA
}

function erro_ytdlp(stderr: string): ErroOperacional {
  const mensagem = traduzir_erro_ytdlp(stderr)
  if (mensagem === MSG_RECUSA) return new ErroOperacional(mensagem, 'Envie o arquivo do vídeo pelo app.', 502)
  if (mensagem === MSG_INDISPONIVEL) return new ErroOperacional(mensagem, 'Confira o link do vídeo.', 404)
  return new ErroOperacional(mensagem, 'Tente de novo mais tarde ou envie o arquivo do vídeo.', 502)
}

const erro_cancelado = (): ErroOperacional => new ErroOperacional('Download cancelado.', 'Inicie o estudo de novo.', 409)

// ---------- execução ----------

export interface DepsYoutube {
  caminhos: CaminhosDownload
  ffmpeg: string
  spawn?: FuncaoSpawn
  script?: string // padrão: <caminhos.raiz>/rodar_ytdlp.py
  listar_pasta?: (pasta: string) => string[]
}

export interface YoutubeDownload {
  // `ao_nome` recebe o título do canal, se o JSON da listagem trouxer (`channel`, `uploader` ou `title`).
  // `limite_completar`: quantos vídeos sem views ou data completar, um a um (padrão LIMITE_COMPLETAR).
  listar_canal(url_canal: string, ao_nome?: (nome: string) => void, limite_completar?: number): Promise<ItemVideo[]>
  obter_video(url: string): Promise<ItemVideo>
  // descobrir-canais · 2.5 · Busca por termo sem API (`ytsearch<n>:`), até `n` vídeos.
  buscar_videos(termo: string, n: number): Promise<VideoBusca[]>
  baixar_video(id: string, pasta: string, signal?: AbortSignal): Promise<string>
}

const spawnar_real: FuncaoSpawn = (binario, args, ops) => spawn(binario, args, ops) as unknown as FilhoProcesso

interface Saida { codigo: number | null; stdout: string; stderr: string }

export function criar_youtube_download(deps: DepsYoutube): YoutubeDownload {
  const spawnar = deps.spawn ?? spawnar_real
  const script = deps.script ?? path.join(deps.caminhos.raiz, 'rodar_ytdlp.py')
  const listar_pasta = deps.listar_pasta ?? ((p: string) => readdirSync(p))
  const base = argumentos_base(deps.caminhos, deps.ffmpeg)

  function rodar(args: string[], signal?: AbortSignal): Promise<Saida> {
    if (signal?.aborted) return Promise.reject(erro_cancelado())
    return new Promise<Saida>((resolve, reject) => {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        GANGOY_DOWNLOAD_SITE: deps.caminhos.site,
      }
      let filho: FilhoProcesso
      try {
        filho = spawnar(deps.caminhos.python, [script, ...base, ...args], { stdio: ['pipe', 'pipe', 'pipe'], env })
      } catch {
        reject(new ErroOperacional('Não foi possível abrir o yt-dlp.', 'Reinstale a ferramenta de download.', 500))
        return
      }
      let stdout = ''
      let stderr = ''
      let fim = false
      const terminar = (f: () => void): void => {
        if (fim) return
        fim = true
        signal?.removeEventListener('abort', ao_abortar)
        f()
      }
      const ao_abortar = (): void => { filho.kill(); terminar(() => reject(erro_cancelado())) }
      signal?.addEventListener('abort', ao_abortar, { once: true })
      filho.stdout.on('data', (d: unknown) => { stdout += String(d) })
      filho.stderr.on('data', (d: unknown) => { stderr += String(d) })
      filho.stdin.on('error', () => { /* EPIPE ignorado */ })
      filho.on('error', () => terminar(() => reject(new ErroOperacional('Não foi possível abrir o yt-dlp.', 'Reinstale a ferramenta de download.', 500))))
      filho.on('close', (codigo: number | null) => terminar(() => resolve({ codigo, stdout, stderr })))
      filho.stdin.end()
    })
  }

  async function rodar_json(args: string[]): Promise<unknown> {
    const r = await rodar(args)
    if (r.codigo !== 0) throw erro_ytdlp(r.stderr)
    try {
      return JSON.parse(r.stdout)
    } catch {
      throw new ErroOperacional('Resposta inválida do yt-dlp.', 'Tente de novo mais tarde.', 502)
    }
  }

  const detalhes = (id: string): Promise<unknown> => rodar_json(['--skip-download', '-J', `${BASE}/watch?v=${id}`])

  async function listar_canal(url_canal: string, ao_nome?: (nome: string) => void, limite_completar = LIMITE_COMPLETAR): Promise<ItemVideo[]> {
    const raiz = url_canal.replace(/\/+$/, '')
    const json = await rodar_json(['--flat-playlist', '-J', `${raiz}/videos`])
    const nome = nome_canal(json)
    if (nome) ao_nome?.(nome)
    const itens = interpretar_listagem(json)
    const faltando = itens.filter((i) => i.views === null || i.publicado_em === null).slice(0, limite_completar)
    for (const item of faltando) {
      try {
        const completo = interpretar_item(await detalhes(item.id))
        if (!completo) continue
        item.views ??= completo.views
        item.publicado_em ??= completo.publicado_em
      } catch {
        // Um vídeo que falha não derruba a listagem: fica com o que a listagem trouxe.
      }
    }
    return itens
  }

  async function obter_video(url: string): Promise<ItemVideo> {
    const n = normalizar_url_youtube(url)
    if (!n || n.tipo !== 'video') throw new ErroOperacional(MSG_URL_INVALIDA, 'Cole o link de um vídeo do YouTube.', 400)
    const item = interpretar_item(await detalhes(n.id))
    if (!item) throw new ErroOperacional('O vídeo é uma live ou não tem duração.', 'Escolha um vídeo publicado.', 422)
    return item
  }

  async function buscar_videos(termo: string, n: number): Promise<VideoBusca[]> {
    return interpretar_busca(await rodar_json(['--flat-playlist', '-J', `ytsearch${n}:${termo}`]))
  }

  async function baixar_video(id: string, pasta: string, signal?: AbortSignal): Promise<string> {
    const r = await rodar([
      '-f', FORMATO_720,
      '-o', path.join(pasta, `${id}.%(ext)s`),
      '--merge-output-format', 'mp4',
      `${BASE}/watch?v=${id}`,
    ], signal)
    if (r.codigo !== 0) throw erro_ytdlp(r.stderr)
    const nomes = listar_pasta(pasta).filter((n) => n.startsWith(`${id}.`) && !/\.(part|ytdl|temp)$/i.test(n) && !/\.f\d+\./.test(n))
    const escolhido = nomes.find((n) => n === `${id}.mp4`) ?? nomes[0]
    if (!escolhido) throw new ErroOperacional(MSG_FALHA, 'O yt-dlp terminou sem gerar o arquivo do vídeo.', 502)
    return path.join(pasta, escolhido)
  }

  return { listar_canal, obter_video, buscar_videos, baixar_video }
}
