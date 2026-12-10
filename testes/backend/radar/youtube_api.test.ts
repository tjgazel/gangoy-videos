// descobrir-canais · 2.3 · Cliente da YouTube Data API v3 (design D2 e D4). `fetch` sempre simulado.
import { describe, expect, it } from 'vitest'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { criar_youtube_api, duracao_iso_para_segundos, ErroYoutubeApi } from '../../../backend/radar/youtube_api'
import type { CustoBusca } from '../../../compartilhado/contratos/radar'

const CHAVE = 'AIzaChaveSecreta_0123456789'

interface Chamada { url: URL; chave: string | null }

function fetch_falso(responder: (url: URL) => { status?: number; corpo: unknown }) {
  const chamadas: Chamada[] = []
  const impl = (async (entrada: unknown, init?: RequestInit) => {
    const url = new URL(String(entrada))
    const cabecalhos = new Headers(init?.headers)
    chamadas.push({ url, chave: cabecalhos.get('x-goog-api-key') })
    const r = responder(url)
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return { fetch: impl, chamadas }
}

function criar(responder: (url: URL) => { status?: number; corpo: unknown }) {
  const f = fetch_falso(responder)
  const consumos: CustoBusca[] = []
  const api = criar_youtube_api({ chave: CHAVE, fetch: f.fetch, ao_consumir: (c) => consumos.push(c) })
  return { api, ...f, consumos }
}

const erro_google = (status: number, reason: string) => ({ status, corpo: { error: { code: status, message: `falha ${CHAVE}`, errors: [{ reason }] } } })

describe('buscar_videos (search.list)', () => {
  it('pede os vídeos mais vistos de 90 dias, médios, no idioma e região, com a chave no cabeçalho', async () => {
    const { api, chamadas, consumos } = criar(() => ({
      corpo: { items: [
        { id: { videoId: 'v1' }, snippet: { channelId: 'UCa' } },
        { id: { videoId: 'v2' }, snippet: { channelId: 'UCb' } },
      ] },
    }))
    const achados = await api.buscar_videos({ termo: 'história sombria', idioma: 'pt', publicado_apos: '2026-09-11T00:00:00.000Z' })
    expect(achados).toEqual([{ video_id: 'v1', canal_yt_id: 'UCa' }, { video_id: 'v2', canal_yt_id: 'UCb' }])
    expect(chamadas).toHaveLength(1)
    const p = chamadas[0].url
    expect(p.pathname).toBe('/youtube/v3/search')
    expect(Object.fromEntries(p.searchParams)).toMatchObject({
      part: 'snippet', type: 'video', order: 'viewCount', q: 'história sombria', maxResults: '50',
      publishedAfter: '2026-09-11T00:00:00.000Z', relevanceLanguage: 'pt', regionCode: 'BR', videoDuration: 'medium',
    })
    expect(p.searchParams.has('key')).toBe(false)
    expect(chamadas[0].chave).toBe(CHAVE)
    expect(consumos).toEqual([{ buscas: 1, unidades: 0 }])
  })

  it('inglês usa a região US', async () => {
    const { api, chamadas } = criar(() => ({ corpo: { items: [] } }))
    await api.buscar_videos({ termo: 'dark history', idioma: 'en', publicado_apos: '2026-09-11T00:00:00.000Z' })
    expect(chamadas[0].url.searchParams.get('regionCode')).toBe('US')
    expect(chamadas[0].url.searchParams.get('relevanceLanguage')).toBe('en')
  })
})

describe('ler_canais (channels.list)', () => {
  it('lê em lotes de 50 e soma 1 unidade por chamada', async () => {
    const { api, chamadas, consumos } = criar((url) => ({
      corpo: { items: url.searchParams.get('id')!.split(',').map((id) => ({
        id,
        snippet: { title: `Canal ${id}`, publishedAt: '2026-01-05T10:00:00Z', country: 'BR', customUrl: `@${id}` },
        statistics: { subscriberCount: '1500', viewCount: '90000', videoCount: '12' },
        contentDetails: { relatedPlaylists: { uploads: `UU${id.slice(2)}` } },
      })) },
    }))
    const ids = Array.from({ length: 120 }, (_, i) => `UC${i}`)
    const canais = await api.ler_canais(ids)
    expect(chamadas.map((c) => c.url.searchParams.get('id')!.split(',').length)).toEqual([50, 50, 20])
    expect(chamadas[0].url.searchParams.get('part')).toBe('snippet,statistics,contentDetails')
    expect(canais).toHaveLength(120)
    expect(canais[0]).toEqual({
      id: 'UC0', nome: 'Canal UC0', url: 'https://www.youtube.com/channel/UC0', pais: 'BR',
      inscritos: 1500, views_total: 90000, num_videos: 12, criado_em: '2026-01-05T10:00:00.000Z', uploads_playlist: 'UU0',
    })
    expect(consumos).toEqual([{ buscas: 0, unidades: 1 }, { buscas: 0, unidades: 1 }, { buscas: 0, unidades: 1 }])
  })

  it('inscritos ocultos viram null e sem ids não chama a API', async () => {
    const { api, chamadas } = criar(() => ({
      corpo: { items: [{
        id: 'UCx', snippet: { title: 'X', publishedAt: '2026-01-05T10:00:00Z' },
        statistics: { hiddenSubscriberCount: true, viewCount: '10', videoCount: '2' },
        contentDetails: { relatedPlaylists: { uploads: 'UUx' } },
      }] },
    }))
    expect(await api.ler_canais([])).toEqual([])
    expect(chamadas).toHaveLength(0)
    const [canal] = await api.ler_canais(['UCx'])
    expect(canal.inscritos).toBeNull()
    expect(canal.pais).toBeNull()
  })
})

describe('ler_uploads (playlistItems.list)', () => {
  it('pede 15 itens da playlist de uploads', async () => {
    const { api, chamadas, consumos } = criar(() => ({
      corpo: { items: [{
        snippet: { title: 'Vídeo 1', publishedAt: '2026-12-01T10:00:00Z', thumbnails: { medium: { url: 'https://i.ytimg.com/vi/v1/mqdefault.jpg' } } },
        contentDetails: { videoId: 'v1' },
      }, {
        snippet: { title: 'Vídeo 2', publishedAt: '2026-11-20T10:00:00Z', thumbnails: {} },
        contentDetails: { videoId: 'v2' },
      }] },
    }))
    const itens = await api.ler_uploads('UUx')
    expect(chamadas[0].url.pathname).toBe('/youtube/v3/playlistItems')
    expect(chamadas[0].url.searchParams.get('playlistId')).toBe('UUx')
    expect(chamadas[0].url.searchParams.get('maxResults')).toBe('15')
    expect(itens).toEqual([
      { video_id: 'v1', titulo: 'Vídeo 1', publicado_em: '2026-12-01T10:00:00.000Z', thumbnail: 'https://i.ytimg.com/vi/v1/mqdefault.jpg' },
      { video_id: 'v2', titulo: 'Vídeo 2', publicado_em: '2026-11-20T10:00:00.000Z', thumbnail: null },
    ])
    expect(consumos).toEqual([{ buscas: 0, unidades: 1 }])
  })
})

describe('ler_videos (videos.list)', () => {
  it('lê em lotes de 50, com duração em segundos e views', async () => {
    const { api, chamadas, consumos } = criar((url) => ({
      corpo: { items: url.searchParams.get('id')!.split(',').map((id) => ({
        id, contentDetails: { duration: 'PT1H2M3S' }, statistics: { viewCount: '777' }, snippet: { defaultAudioLanguage: 'pt-BR' },
      })) },
    }))
    const videos = await api.ler_videos(Array.from({ length: 51 }, (_, i) => `v${i}`))
    expect(chamadas.map((c) => c.url.searchParams.get('id')!.split(',').length)).toEqual([50, 1])
    expect(chamadas[0].url.searchParams.get('part')).toBe('snippet,contentDetails,statistics')
    expect(videos).toHaveLength(51)
    expect(videos[0]).toEqual({ video_id: 'v0', duracao_s: 3723, views: 777, idioma_audio: 'pt' })
    expect(consumos).toHaveLength(2)
  })

  it('views ocultas viram null', async () => {
    const { api } = criar(() => ({ corpo: { items: [{ id: 'v', contentDetails: { duration: 'PT5M' }, statistics: {} }] } }))
    expect(await api.ler_videos(['v'])).toEqual([{ video_id: 'v', duracao_s: 300, views: null, idioma_audio: null }])
  })
})

describe('duracao_iso_para_segundos', () => {
  it.each([['PT45S', 45], ['PT4M13S', 253], ['PT2H', 7200], ['P0D', 0], ['P1DT1H', 90000], ['lixo', 0]])('%s', (iso, s) => {
    expect(duracao_iso_para_segundos(iso)).toBe(s)
  })
})

describe('consumo e erros', () => {
  it('consumo() acumula o total das chamadas', async () => {
    const { api } = criar(() => ({ corpo: { items: [] } }))
    await api.buscar_videos({ termo: 'a', idioma: 'pt', publicado_apos: '2026-09-11T00:00:00.000Z' })
    await api.ler_canais(['UC1'])
    expect(api.consumo()).toEqual({ buscas: 1, unidades: 1 })
  })

  it.each([
    ['keyInvalid', 400, 'chave_invalida', /A chave foi recusada pelo YouTube\./],
    ['accessNotConfigured', 403, 'api_desativada', /não está ativada/],
    ['quotaExceeded', 403, 'cota', /cota diária/],
  ])('%s vira erro em pt-BR, conta o consumo e não vaza a chave', async (reason, status, motivo, mensagem) => {
    const { api, consumos } = criar(() => erro_google(status, reason))
    const erro = await api.ler_canais(['UC1']).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroYoutubeApi)
    expect(erro).toBeInstanceOf(ErroOperacional)
    const e = erro as ErroYoutubeApi
    expect(e.motivo).toBe(motivo)
    expect(e.mensagem).toMatch(mensagem)
    expect(JSON.stringify({ m: e.mensagem, s: e.sugestao, t: e.message })).not.toContain(CHAVE)
    expect(consumos).toEqual([{ buscas: 0, unidades: 1 }])
  })

  it('chave inválida pelo formato novo do Google (details API_KEY_INVALID)', async () => {
    const { api } = criar(() => ({ status: 400, corpo: { error: { code: 400, message: 'API key not valid', details: [{ reason: 'API_KEY_INVALID' }] } } }))
    const erro = (await api.ler_canais(['UC1']).catch((e: unknown) => e)) as ErroYoutubeApi
    expect(erro.motivo).toBe('chave_invalida')
  })

  it('erro de cota em search.list conta 1 busca', async () => {
    const { api, consumos } = criar(() => erro_google(403, 'quotaExceeded'))
    await api.buscar_videos({ termo: 'a', idioma: 'pt', publicado_apos: '2026-09-11T00:00:00.000Z' }).catch(() => {})
    expect(consumos).toEqual([{ buscas: 1, unidades: 0 }])
  })

  it('falha de rede vira erro em pt-BR sem o texto da causa e sem consumo', async () => {
    const consumos: CustoBusca[] = []
    const api = criar_youtube_api({
      chave: CHAVE,
      fetch: (async () => { throw new Error(`ECONNRESET https://www.googleapis.com/?key=${CHAVE}`) }) as typeof fetch,
      ao_consumir: (c) => consumos.push(c),
    })
    const e = (await api.ler_canais(['UC1']).catch((x: unknown) => x)) as ErroYoutubeApi
    expect(e.motivo).toBe('rede')
    expect(e.mensagem).toMatch(/Não foi possível falar com o YouTube/)
    expect(JSON.stringify([e.mensagem, e.sugestao, e.message])).not.toContain(CHAVE)
    expect(consumos).toEqual([])
  })

  it('outro erro do Google vira mensagem genérica com o status, sem o texto original', async () => {
    const { api } = criar(() => erro_google(500, 'backendError'))
    const e = (await api.ler_canais(['UC1']).catch((x: unknown) => x)) as ErroYoutubeApi
    expect(e.motivo).toBe('outro')
    expect(e.mensagem).toContain('500')
    expect(JSON.stringify([e.mensagem, e.sugestao])).not.toContain(CHAVE)
  })
})

describe('testar_chave', () => {
  it('faz uma leitura de 1 unidade e responde sem erro', async () => {
    const { api, chamadas, consumos } = criar(() => ({ corpo: { items: [] } }))
    await api.testar_chave()
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].url.pathname).toBe('/youtube/v3/channels')
    expect(chamadas[0].url.searchParams.get('part')).toBe('id')
    expect(consumos).toEqual([{ buscas: 0, unidades: 1 }])
  })
})
