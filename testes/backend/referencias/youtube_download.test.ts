// estudar-referencias 1.2 · Listagem e download do YouTube (design D1, D2, D3).
// Spawn falso: nada roda o yt-dlp nem baixa do YouTube.
import { describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import path from 'node:path'
import {
  argumentos_base,
  canais_distintos,
  criar_youtube_download,
  interpretar_busca,
  interpretar_listagem,
  MSG_URL_INVALIDA,
  normalizar_url_youtube,
  traduzir_erro_ytdlp,
  MSG_RECUSA,
  MSG_INDISPONIVEL,
} from '../../../backend/referencias/youtube_download'
import { caminhos_download } from '../../../backend/ferramentas/instalar_download'
import type { FilhoProcesso, FuncaoSpawn } from '../../../backend/voz/servico_tts'
import { ErroOperacional } from '../../../backend/nucleo/erros'

interface Resposta { stdout?: string; stderr?: string; codigo?: number }
interface Chamada { binario: string; args: string[]; env?: NodeJS.ProcessEnv }

function spawn_falso(responder: (args: string[]) => Resposta): { spawn: FuncaoSpawn; chamadas: Chamada[] } {
  const chamadas: Chamada[] = []
  const spawn: FuncaoSpawn = (binario, args, ops) => {
    chamadas.push({ binario, args, env: ops.env })
    const r = responder(args)
    const filho = new EventEmitter() as EventEmitter & FilhoProcesso
    const stdout = new EventEmitter()
    const stderr = new EventEmitter()
    const stdin = Object.assign(new EventEmitter(), { write: () => true, end: () => {} })
    Object.assign(filho, { stdout, stderr, stdin, kill: () => true })
    setImmediate(() => {
      if (r.stdout) stdout.emit('data', r.stdout)
      if (r.stderr) stderr.emit('data', r.stderr)
      filho.emit('close', r.codigo ?? 0)
    })
    return filho
  }
  return { spawn, chamadas }
}

const C = caminhos_download('D:/app/ferramentas', 'D:/app/ferramentas/python/python.exe')
const FFMPEG = 'D:/app/ferramentas/ffmpeg/ffmpeg.exe'

describe('normalizar_url_youtube', () => {
  it.each([
    ['https://www.youtube.com/@CanalX/videos', { tipo: 'canal', url: 'https://www.youtube.com/@CanalX' }],
    ['youtube.com/@CanalX/', { tipo: 'canal', url: 'https://www.youtube.com/@CanalX' }],
    ['https://m.youtube.com/@CanalX/featured?si=abc', { tipo: 'canal', url: 'https://www.youtube.com/@CanalX' }],
    ['https://www.youtube.com/channel/UC1234567890abcdefghijkl/streams', { tipo: 'canal', url: 'https://www.youtube.com/channel/UC1234567890abcdefghijkl' }],
    ['https://youtube.com/c/MeuCanal', { tipo: 'canal', url: 'https://www.youtube.com/c/MeuCanal' }],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s', { tipo: 'video', id: 'dQw4w9WgXcQ', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
    ['https://youtu.be/dQw4w9WgXcQ?si=xyz', { tipo: 'video', id: 'dQw4w9WgXcQ', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }],
    ['https://www.youtube.com/shorts/abcDEF12345/', { tipo: 'video', id: 'abcDEF12345', url: 'https://www.youtube.com/watch?v=abcDEF12345' }],
    ['https://m.youtube.com/watch?feature=share&v=abcDEF12345', { tipo: 'video', id: 'abcDEF12345', url: 'https://www.youtube.com/watch?v=abcDEF12345' }],
  ])('%s', (url, esperado) => {
    expect(normalizar_url_youtube(url)).toEqual(esperado)
  })

  it.each(['https://vimeo.com/123', 'https://www.youtube.com/', 'https://www.youtube.com/watch?v=curto', 'não é url', '', 'https://notyoutube.com/@x'])(
    'recusa %s',
    (url) => {
      expect(normalizar_url_youtube(url)).toBeNull()
    },
  )

  it('exporta a mensagem do 400', () => {
    expect(MSG_URL_INVALIDA).toBe('Use o link de um canal ou de um vídeo do YouTube.')
  })
})

describe('argumentos_base', () => {
  it('sem config, sem cookies, deno e ffmpeg do app', () => {
    expect(argumentos_base(C, FFMPEG)).toEqual([
      '--ignore-config', '--no-cookies-from-browser', '--no-cookies',
      '--js-runtimes', `deno:${C.deno}`, '--ffmpeg-location', FFMPEG,
    ])
  })
})

const LISTAGEM = {
  _type: 'playlist',
  id: 'UC1234567890abcdefghijkl',
  title: 'CanalX - Videos',
  entries: [
    { _type: 'url', ie_key: 'Youtube', id: 'aaaaaaaaaaa', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', title: 'Vídeo A', duration: 612, view_count: 15000, timestamp: 1765000000, live_status: null },
    { _type: 'url', ie_key: 'Youtube', id: 'bbbbbbbbbbb', title: 'Vídeo B', duration: 480.0, view_count: null, upload_date: '20251101', live_status: 'not_live' },
    { _type: 'url', ie_key: 'Youtube', id: 'ccccccccccc', title: 'Live agora', duration: null, view_count: 300, live_status: 'is_live' },
    { _type: 'url', ie_key: 'Youtube', id: 'ddddddddddd', title: 'Live antiga', duration: 3600, view_count: 900, live_status: 'was_live' },
    { _type: 'url', ie_key: 'Youtube', id: 'eeeeeeeeeee', title: 'Vídeo E', duration: 300, view_count: 42 },
  ],
}

describe('interpretar_listagem', () => {
  it('converte, filtra lives e itens sem duração', () => {
    expect(interpretar_listagem(LISTAGEM)).toEqual([
      { id: 'aaaaaaaaaaa', titulo: 'Vídeo A', duracao_s: 612, views: 15000, publicado_em: new Date(1765000000 * 1000).toISOString() },
      { id: 'bbbbbbbbbbb', titulo: 'Vídeo B', duracao_s: 480, views: null, publicado_em: '2025-11-01T00:00:00.000Z' },
      { id: 'eeeeeeeeeee', titulo: 'Vídeo E', duracao_s: 300, views: 42, publicado_em: null },
    ])
  })

  it('JSON sem entries vira lista vazia', () => {
    expect(interpretar_listagem({})).toEqual([])
  })
})

describe('listar_canal', () => {
  it('lista /videos e completa só os itens com views ou data faltando', async () => {
    const { spawn, chamadas } = spawn_falso((args) => {
      const url = args[args.length - 1]
      if (url.endsWith('/videos')) return { stdout: JSON.stringify(LISTAGEM) }
      if (url.endsWith('bbbbbbbbbbb')) return { stdout: JSON.stringify({ id: 'bbbbbbbbbbb', title: 'Vídeo B', duration: 480, view_count: 777, upload_date: '20251101' }) }
      if (url.endsWith('eeeeeeeeeee')) return { stdout: JSON.stringify({ id: 'eeeeeeeeeee', title: 'Vídeo E', duration: 300, view_count: 42, timestamp: 1760000000 }) }
      return { codigo: 1, stderr: 'ERROR: inesperado' }
    })
    const yt = criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn })
    const itens = await yt.listar_canal('https://www.youtube.com/@CanalX')

    expect(chamadas).toHaveLength(3)
    expect(chamadas[0].binario).toBe(C.python)
    expect(chamadas[0].args[0]).toBe(path.join(C.raiz, 'rodar_ytdlp.py'))
    expect(chamadas[0].env?.GANGOY_DOWNLOAD_SITE).toBe(C.site)
    expect(chamadas[0].args.slice(1)).toEqual([...argumentos_base(C, FFMPEG), '--flat-playlist', '-J', 'https://www.youtube.com/@CanalX/videos'])
    expect(chamadas[1].args.slice(-3)).toEqual(['--skip-download', '-J', 'https://www.youtube.com/watch?v=bbbbbbbbbbb'])
    expect(chamadas[2].args.slice(-1)).toEqual(['https://www.youtube.com/watch?v=eeeeeeeeeee'])
    expect(itens.map((i) => [i.id, i.views, i.publicado_em])).toEqual([
      ['aaaaaaaaaaa', 15000, new Date(1765000000 * 1000).toISOString()],
      ['bbbbbbbbbbb', 777, '2025-11-01T00:00:00.000Z'],
      ['eeeeeeeeeee', 42, new Date(1760000000 * 1000).toISOString()],
    ])
  })

  it('completa no máximo 60 vídeos', async () => {
    const entries = Array.from({ length: 70 }, (_, i) => ({ id: `v${String(i).padStart(10, '0')}`, title: `V${i}`, duration: 100 }))
    const { spawn, chamadas } = spawn_falso((args) => {
      const url = args[args.length - 1]
      if (url.endsWith('/videos')) return { stdout: JSON.stringify({ entries }) }
      return { stdout: JSON.stringify({ id: url.slice(-11), title: 'x', duration: 100, view_count: 1, upload_date: '20260101' }) }
    })
    const itens = await criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn }).listar_canal('https://www.youtube.com/@CanalX')
    expect(chamadas).toHaveLength(61)
    expect(itens).toHaveLength(70)
    expect(itens[59].views).toBe(1)
    expect(itens[60].views).toBeNull()
  })

  it('completa só até o limite pedido (o radar usa 10)', async () => {
    const entries = Array.from({ length: 70 }, (_, i) => ({ id: `v${String(i).padStart(10, '0')}`, title: `V${i}`, duration: 100 }))
    const { spawn, chamadas } = spawn_falso((args) => {
      const url = args[args.length - 1]
      if (url.endsWith('/videos')) return { stdout: JSON.stringify({ entries }) }
      return { stdout: JSON.stringify({ id: url.slice(-11), title: 'x', duration: 100, view_count: 1, upload_date: '20260101' }) }
    })
    const itens = await criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn }).listar_canal('https://www.youtube.com/@CanalX', undefined, 10)
    expect(chamadas).toHaveLength(11)
    expect(itens[9].views).toBe(1)
    expect(itens[10].views).toBeNull()
  })

  it('falha da listagem vira ErroOperacional traduzido', async () => {
    const { spawn } = spawn_falso(() => ({ codigo: 1, stderr: "WARNING: x\nERROR: [youtube] abc: Sign in to confirm you're not a bot\n" }))
    const yt = criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn })
    const erro = await yt.listar_canal('https://www.youtube.com/@CanalX').catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toBe(MSG_RECUSA)
  })
})

describe('obter_video', () => {
  it('devolve um item no mesmo formato', async () => {
    const { spawn, chamadas } = spawn_falso(() => ({ stdout: JSON.stringify({ id: 'dQw4w9WgXcQ', title: 'Clipe', duration: 212, view_count: 10, upload_date: '20091025' }) }))
    const item = await criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn }).obter_video('https://youtu.be/dQw4w9WgXcQ')
    expect(item).toEqual({ id: 'dQw4w9WgXcQ', titulo: 'Clipe', duracao_s: 212, views: 10, publicado_em: '2009-10-25T00:00:00.000Z' })
    expect(chamadas[0].args.slice(-3)).toEqual(['--skip-download', '-J', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'])
  })
})

describe('baixar_video', () => {
  it('usa 720p, mescla em mp4 e devolve o caminho do arquivo', async () => {
    const { spawn, chamadas } = spawn_falso(() => ({ stdout: '' }))
    const pasta = 'D:/tmp/ref'
    const yt = criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn, listar_pasta: () => ['outro.mp4', 'abcDEF12345.f137.mp4.part', 'abcDEF12345.mp4'] })
    const arquivo = await yt.baixar_video('abcDEF12345', pasta)
    expect(arquivo).toBe(path.join(pasta, 'abcDEF12345.mp4'))
    expect(chamadas[0].args.slice(1)).toEqual([
      ...argumentos_base(C, FFMPEG),
      '-f', 'bv*[height<=720]+ba/b[height<=720]',
      '-o', path.join(pasta, 'abcDEF12345.%(ext)s'),
      '--merge-output-format', 'mp4',
      'https://www.youtube.com/watch?v=abcDEF12345',
    ])
  })

  it('cancelado antes de começar não abre processo', async () => {
    const { spawn, chamadas } = spawn_falso(() => ({}))
    const ctrl = new AbortController()
    ctrl.abort()
    const yt = criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn, listar_pasta: () => [] })
    await expect(yt.baixar_video('abcDEF12345', 'D:/tmp', ctrl.signal)).rejects.toBeInstanceOf(ErroOperacional)
    expect(chamadas).toHaveLength(0)
  })
})

describe('traduzir_erro_ytdlp', () => {
  it.each([
    "ERROR: [youtube] x: Sign in to confirm you're not a bot. Use --cookies",
    'ERROR: unable to download video data: HTTP Error 403: Forbidden',
    'ERROR: [youtube] x: Sign in to confirm your age. This video may be inappropriate for some users.',
    'ERROR: [youtube] x: Private video. Sign in if you\'ve been granted access to this video',
  ])('recusa: %s', (stderr) => {
    expect(traduzir_erro_ytdlp(stderr)).toBe(MSG_RECUSA)
  })

  it.each([
    'ERROR: [youtube] x: Video unavailable',
    'ERROR: [youtube] x: Video unavailable. This video has been removed by the uploader',
  ])('indisponível: %s', (stderr) => {
    expect(traduzir_erro_ytdlp(stderr)).toBe(MSG_INDISPONIVEL)
  })

  it('outro erro leva a última linha útil', () => {
    expect(traduzir_erro_ytdlp('WARNING: algo\nERROR: Unable to extract uploader id\n\n')).toBe('O download falhou. Unable to extract uploader id')
    expect(traduzir_erro_ytdlp('')).toBe('O download falhou.')
  })
})

// descobrir-canais · 2.5 · Busca por termo (`ytsearch`), sem API.
const BUSCA = {
  _type: 'playlist',
  entries: [
    { _type: 'url', id: 'aaaaaaaaaaa', title: 'Vídeo A', duration: 612, view_count: 15000, channel: 'Canal A', channel_id: 'UCaaaaaaaaaaaaaaaaaaaaaa', channel_url: 'https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaaaa', channel_follower_count: 4200 },
    { _type: 'url', id: 'bbbbbbbbbbb', title: 'Outro do A', duration: 480, view_count: 900, channel: 'Canal A', channel_id: 'UCaaaaaaaaaaaaaaaaaaaaaa', channel_url: 'https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaaaa' },
    { _type: 'url', id: 'ccccccccccc', title: 'Vídeo C', duration: 300, view_count: 70, uploader: 'Canal C', channel_id: 'UCcccccccccccccccccccccc' },
    { _type: 'url', id: 'ddddddddddd', title: 'Short', duration: 45, view_count: 999999, channel: 'Canal D', channel_id: 'UCdddddddddddddddddddddd', url: 'https://www.youtube.com/shorts/ddddddddddd' },
    { _type: 'url', id: 'eeeeeeeeeee', title: 'Live', duration: null, view_count: 10, channel: 'Canal E', channel_id: 'UCeeeeeeeeeeeeeeeeeeeeee', live_status: 'is_live' },
    { _type: 'url', id: 'fffffffffff', title: 'Sem canal', duration: 400, view_count: 5 },
  ],
}

describe('interpretar_busca e canais_distintos', () => {
  it('mantém só vídeos longos de canal conhecido, sem shorts nem lives', () => {
    const videos = interpretar_busca(BUSCA)
    expect(videos.map((v) => v.id)).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'])
    expect(videos[0]).toMatchObject({ titulo: 'Vídeo A', views: 15000, canal_yt_id: 'UCaaaaaaaaaaaaaaaaaaaaaa', canal_nome: 'Canal A', inscritos: 4200 })
    expect(videos[2]).toMatchObject({ canal_nome: 'Canal C', canal_url: 'https://www.youtube.com/channel/UCcccccccccccccccccccccc', inscritos: null })
  })

  it('agrupa por canal, na ordem em que aparecem, guardando os inscritos que houver', () => {
    expect(canais_distintos(interpretar_busca(BUSCA))).toEqual([
      { canal_yt_id: 'UCaaaaaaaaaaaaaaaaaaaaaa', nome: 'Canal A', url: 'https://www.youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaaaa', inscritos: 4200 },
      { canal_yt_id: 'UCcccccccccccccccccccccc', nome: 'Canal C', url: 'https://www.youtube.com/channel/UCcccccccccccccccccccccc', inscritos: null },
    ])
  })

  it('JSON sem entries vira lista vazia', () => {
    expect(interpretar_busca({})).toEqual([])
    expect(canais_distintos([])).toEqual([])
  })
})

describe('buscar_videos', () => {
  it('roda ytsearch<n>:termo com --flat-playlist e interpreta o resultado', async () => {
    const { spawn, chamadas } = spawn_falso(() => ({ stdout: JSON.stringify(BUSCA) }))
    const yt = criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn })
    const videos = await yt.buscar_videos('história sombria', 30)
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].args.slice(1)).toEqual([...argumentos_base(C, FFMPEG), '--flat-playlist', '-J', 'ytsearch30:história sombria'])
    expect(videos.map((v) => v.id)).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'])
  })

  it('falha do yt-dlp vira ErroOperacional em pt-BR', async () => {
    const { spawn } = spawn_falso(() => ({ codigo: 1, stderr: 'ERROR: Sign in to confirm you are not a bot' }))
    const yt = criar_youtube_download({ caminhos: C, ffmpeg: FFMPEG, spawn })
    const erro = await yt.buscar_videos('x', 30).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toBe(MSG_RECUSA)
  })
})
