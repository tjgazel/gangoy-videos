// descobrir-canais · 4.2 e 4.3 · Job `descobrir_canais`: coleta pela YouTube Data API e pelo yt-dlp
// (spec radar-nichos: "Coleta pela YouTube Data API" e "Busca sem API pelo yt-dlp"). API, yt-dlp e
// relógio simulados; banco com as migrações reais.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import { criar_radar, type Radar } from '../../../backend/radar/radar'
import { ErroYoutubeApi, type CanalYoutube, type UploadYoutube, type VideoYoutube } from '../../../backend/radar/youtube_api'
import { criar_manipulador_descobrir_canais, deps_descobrir_canais_padrao, type DepsDescobrirCanais } from '../../../backend/radar/job_descobrir_canais'
import { criar_cota } from '../../../backend/radar/cota'
import type { ItemVideo, VideoBusca } from '../../../backend/referencias/youtube_download'
import type { FonteBusca, TemaEntrada } from '../../../compartilhado/contratos/radar'

const AGORA = Date.parse('2026-12-10T12:00:00.000Z')

let tmp: BancoTemporario
let radar: Radar

beforeEach(() => {
  tmp = banco_temporario()
  radar = criar_radar({ banco: tmp.banco, resolver_workspace: () => 'workspace-falso' })
})
afterEach(() => tmp.fechar())

const tema_base: TemaEntrada = {
  nome: 'Mistérios históricos',
  palavras_chave: ['mistério', 'história'],
  exclusoes: ['gameplay'],
  idiomas: ['pt', 'en'],
  termos: { pt: ['mistérios sombrios'], en: ['dark history'] },
}

function nova_busca(fonte: FonteBusca, tema: TemaEntrada = tema_base) {
  const t = radar.criar_tema(tema)
  return { tema: t, busca: radar.criar_busca(t.id, { termos: t.termos, fonte, custo_estimado: null }) }
}

function apoio(busca_id: string) {
  const reportar = vi.fn()
  const a: ApoioJob = { job: { id: 'j1' } as Job, parametros: { busca_id }, signal: new AbortController().signal, url_comfyui: null, reportar }
  return { a, reportar }
}

const etapas = (reportar: ReturnType<typeof vi.fn>): string[] => reportar.mock.calls.map((c) => c[1] as string)

// ---------- API ----------

const dia = (n: number) => new Date(AGORA - n * 86_400_000).toISOString()

function canal_api(id: string, extra: Partial<CanalYoutube> = {}): CanalYoutube {
  return {
    id, nome: `Canal ${id}`, url: `https://www.youtube.com/channel/${id}`, pais: 'BR', inscritos: 20_000, views_total: 900_000,
    num_videos: 40, criado_em: dia(240), uploads_playlist: `UU${id}`, ...extra,
  }
}

// 13 envios por canal: o 12º e o 13º são shorts (45 s) e o 5º é uma live (duração 0).
function uploads_do(playlist: string): UploadYoutube[] {
  return Array.from({ length: 13 }, (_, i) => ({
    video_id: `${playlist}-v${i + 1}`, titulo: `Vídeo ${i + 1}`, publicado_em: dia(i + 1), thumbnail: `https://i.ytimg.com/vi/${playlist}-v${i + 1}/mqdefault.jpg`,
  }))
}

function video_do(id: string): VideoYoutube {
  const n = Number(id.split('-v')[1])
  return { video_id: id, duracao_s: n >= 12 ? 45 : n === 5 ? 0 : 600, views: 50_000, idioma_audio: null }
}

interface Falhas { videos_na_chamada?: number; idioma_do_canal?: Record<string, string> }

function api_falsa(canais: CanalYoutube[], falhas: Falhas = {}) {
  let chamadas_videos = 0
  return {
    buscar_videos: vi.fn(async ({ idioma }: { idioma: string }) =>
      idioma === 'pt' ? canais.flatMap((c) => [{ video_id: `${c.id}-s1`, canal_yt_id: c.id }, { video_id: `${c.id}-s2`, canal_yt_id: c.id }]) : []),
    ler_canais: vi.fn(async (ids: string[]) => canais.filter((c) => ids.includes(c.id))),
    ler_uploads: vi.fn(async (playlist: string) => uploads_do(playlist)),
    ler_videos: vi.fn(async (ids: string[]): Promise<VideoYoutube[]> => {
      chamadas_videos++
      if (chamadas_videos === falhas.videos_na_chamada) {
        throw new ErroYoutubeApi('cota', 'A cota diária do YouTube acabou.', 'Tente depois da meia-noite do Pacífico ou use a busca sem a API.', 502)
      }
      return ids.map((id) => {
        const canal = Object.keys(falhas.idioma_do_canal ?? {}).find((c) => id.startsWith(`UU${c}-`))
        return { ...video_do(id), idioma_audio: canal ? falhas.idioma_do_canal![canal] : null }
      })
    }),
    consumo: vi.fn(() => ({ buscas: 1, unidades: 18 })),
  }
}

function deps_api(api: ReturnType<typeof api_falsa>, extra: Partial<DepsDescobrirCanais> = {}): DepsDescobrirCanais {
  return {
    radar,
    api: () => api,
    cota: { marcar_esgotada: vi.fn() },
    youtube: { buscar_videos: vi.fn(), listar_canal: vi.fn() },
    agora: () => AGORA,
    ...extra,
  }
}

const seis_canais = () => [
  canal_api('UC1'), canal_api('UC2'), canal_api('UC3', { nome: 'Gameplay Mania' }), canal_api('UC4'), canal_api('UC5'), canal_api('UC6'),
]

describe('descobrir_canais pela API', () => {
  it('6 canais com 1 excluído: 5 candidatos com estatísticas e amostra, busca concluída com o custo real', async () => {
    const api = api_falsa(seis_canais())
    const { tema, busca } = nova_busca('api')
    await criar_manipulador_descobrir_canais(deps_api(api))(apoio(busca.id).a)

    const candidatos = radar.listar_candidatos(tema.id)
    expect(candidatos.map((c) => c.canal_yt_id).sort()).toEqual(['UC1', 'UC2', 'UC4', 'UC5', 'UC6'])
    const c = candidatos.find((x) => x.canal_yt_id === 'UC1')!
    expect(c).toMatchObject({ nome: 'Canal UC1', idioma: 'pt', inscritos: 20_000, criado_no_youtube: dia(240), busca_id: busca.id })
    expect(c.nota).not.toBeNull()
    const concluida = radar.obter_busca(busca.id)!
    expect(concluida).toMatchObject({ estado: 'concluida', fonte: 'api', custo_real: { buscas: 1, unidades: 18 } })
    expect(concluida.painel).toMatchObject({ pt: { canais: 5 }, en: { canais: 0 } })
  })

  it('a amostra tem até 10 vídeos de 3 min ou mais, sem shorts nem lives, e a busca pede 90 dias por termo e idioma', async () => {
    const api = api_falsa([canal_api('UC1')])
    const { tema, busca } = nova_busca('api')
    await criar_manipulador_descobrir_canais(deps_api(api))(apoio(busca.id).a)

    const amostra = radar.listar_candidatos(tema.id)[0]!.amostra
    expect(amostra).toHaveLength(10)
    expect(amostra.every((v) => v.duracao_s >= 180)).toBe(true)
    expect(amostra.map((v) => v.video_id)).not.toContain('UUUC1-v5')
    expect(amostra[0]).toMatchObject({ video_id: 'UUUC1-v1', titulo: 'Vídeo 1', views: 50_000 })
    expect(api.buscar_videos).toHaveBeenCalledTimes(2)
    expect(api.buscar_videos).toHaveBeenCalledWith({ termo: 'mistérios sombrios', idioma: 'pt', publicado_apos: new Date(AGORA - 90 * 86_400_000).toISOString() })
    expect(api.buscar_videos).toHaveBeenCalledWith(expect.objectContaining({ termo: 'dark history', idioma: 'en' }))
  })

  it('canal cujos vídeos falam outro idioma fica de fora; sem idioma informado, o canal fica', async () => {
    const api = api_falsa([canal_api('UC1'), canal_api('UC2'), canal_api('UC3')], { idioma_do_canal: { UC1: 'pt', UC2: 'ru' } })
    const { tema, busca } = nova_busca('api')
    await criar_manipulador_descobrir_canais(deps_api(api))(apoio(busca.id).a)
    expect(radar.listar_candidatos(tema.id).map((c) => c.canal_yt_id).sort()).toEqual(['UC1', 'UC3'])
  })

  it('exclusão nos títulos da amostra também deixa o canal de fora', async () => {
    const api = api_falsa([canal_api('UC1'), canal_api('UC2')])
    api.ler_uploads.mockImplementation(async (p: string) => uploads_do(p).map((u) => ({ ...u, titulo: p === 'UUUC2' ? 'Gameplay ao vivo' : u.titulo })))
    const { tema, busca } = nova_busca('api')
    await criar_manipulador_descobrir_canais(deps_api(api))(apoio(busca.id).a)
    expect(radar.listar_candidatos(tema.id).map((c) => c.canal_yt_id)).toEqual(['UC1'])
  })

  it('reporta o progresso por etapa, em ordem crescente', async () => {
    const api = api_falsa([canal_api('UC1')])
    const { busca } = nova_busca('api')
    const { a, reportar } = apoio(busca.id)
    await criar_manipulador_descobrir_canais(deps_api(api))(a)

    expect([...new Set(etapas(reportar))]).toEqual(['Buscando vídeos', 'Lendo os canais', 'Lendo os vídeos dos canais', 'Montando o painel'])
    const progressos = reportar.mock.calls.map((c) => c[0] as number)
    expect(progressos).toEqual([...progressos].sort((x, y) => x - y))
    expect(Math.max(...progressos)).toBeLessThan(100)
  })

  it('erro de cota no meio: mantém os candidatos completos, marca esgotada, grava o custo e termina em erro', async () => {
    const api = api_falsa([canal_api('UC1'), canal_api('UC2'), canal_api('UC3'), canal_api('UC4'), canal_api('UC5')], { videos_na_chamada: 2 })
    const cota = { marcar_esgotada: vi.fn() }
    const { tema, busca } = nova_busca('api')

    await expect(criar_manipulador_descobrir_canais(deps_api(api, { cota }))(apoio(busca.id).a)).rejects.toMatchObject({ motivo: 'cota' })

    expect(radar.listar_candidatos(tema.id).map((c) => c.canal_yt_id).sort()).toEqual(['UC1', 'UC2', 'UC3'])
    expect(cota.marcar_esgotada).toHaveBeenCalledTimes(1)
    expect(radar.obter_busca(busca.id)).toMatchObject({
      estado: 'erro', erro: 'A cota diária do YouTube acabou.', custo_real: { buscas: 1, unidades: 18 }, painel: null,
    })
  })

  it('outro erro da API não marca a cota como esgotada', async () => {
    const api = api_falsa([canal_api('UC1')])
    api.ler_canais.mockRejectedValue(new ErroYoutubeApi('rede', 'Não foi possível falar com o YouTube.', 'Confira a conexão.', 502))
    const cota = { marcar_esgotada: vi.fn() }
    const { busca } = nova_busca('api')
    await expect(criar_manipulador_descobrir_canais(deps_api(api, { cota }))(apoio(busca.id).a)).rejects.toMatchObject({ motivo: 'rede' })
    expect(cota.marcar_esgotada).not.toHaveBeenCalled()
    expect(radar.obter_busca(busca.id)!.estado).toBe('erro')
  })

  it('canal que aparece em dois termos ou idiomas vira um candidato só, no idioma da primeira busca', async () => {
    const api = api_falsa([canal_api('UC1')])
    api.buscar_videos.mockImplementation(async () => [{ video_id: 'x', canal_yt_id: 'UC1' }])
    const { tema, busca } = nova_busca('api')
    await criar_manipulador_descobrir_canais(deps_api(api))(apoio(busca.id).a)
    expect(radar.listar_candidatos(tema.id)).toHaveLength(1)
    expect(radar.listar_candidatos(tema.id)[0]!.idioma).toBe('pt')
    expect(api.ler_canais).toHaveBeenCalledWith(['UC1'])
  })

  it('busca inexistente termina em erro claro', async () => {
    await expect(criar_manipulador_descobrir_canais(deps_api(api_falsa([])))(apoio('nao-existe').a)).rejects.toThrow('A busca não existe mais.')
  })
})

// ---------- yt-dlp ----------

function video_busca(canal: string, extra: Partial<VideoBusca> = {}): VideoBusca {
  return {
    id: `${canal}-s1`, titulo: 'Vídeo', duracao_s: 600, views: 1000, publicado_em: dia(3),
    canal_yt_id: canal, canal_nome: `Canal ${canal}`, canal_url: `https://www.youtube.com/channel/${canal}`, inscritos: null, ...extra,
  }
}

const item = (id: string, duracao_s = 600, extra: Partial<ItemVideo> = {}): ItemVideo =>
  ({ id, titulo: `Título ${id}`, duracao_s, views: 2000, publicado_em: dia(5), ...extra })

function deps_ytdlp(youtube: DepsDescobrirCanais['youtube']) {
  const api = vi.fn()
  const cota = { marcar_esgotada: vi.fn() }
  return { api, cota, deps: { radar, api, cota, youtube, agora: () => AGORA } as DepsDescobrirCanais }
}

describe('descobrir_canais pelo fallback yt-dlp', () => {
  it('4 canais sem inscritos viram 4 candidatos "dados parciais", fonte ytdlp e nenhum consumo de cota', async () => {
    const youtube = {
      buscar_videos: vi.fn(async (_termo: string, _n: number) => ['A', 'B', 'C', 'D'].map((c) => video_busca(c))),
      listar_canal: vi.fn(async () => [item('a1'), item('a2')]),
    }
    const { api, cota, deps } = deps_ytdlp(youtube)
    const { tema, busca } = nova_busca('ytdlp', { ...tema_base, termos: { pt: ['mistérios sombrios'] } })
    await criar_manipulador_descobrir_canais(deps)(apoio(busca.id).a)

    const candidatos = radar.listar_candidatos(tema.id)
    expect(candidatos).toHaveLength(4)
    expect(candidatos.every((c) => c.parcial && c.inscritos === null && c.criado_no_youtube === null)).toBe(true)
    expect(candidatos[0]!.amostra[0]).toMatchObject({ video_id: 'a1', thumbnail: 'https://i.ytimg.com/vi/a1/mqdefault.jpg' })
    expect(radar.obter_busca(busca.id)).toMatchObject({ estado: 'concluida', fonte: 'ytdlp', custo_real: null })
    expect(youtube.buscar_videos).toHaveBeenCalledWith('mistérios sombrios', 30)
    expect(api).not.toHaveBeenCalled()
    expect(cota.marcar_esgotada).not.toHaveBeenCalled()
  })

  it('usa os inscritos da busca quando vierem, descarta shorts da amostra e respeita as exclusões', async () => {
    const youtube = {
      buscar_videos: vi.fn(async () => [video_busca('A', { inscritos: 5000 }), video_busca('B', { canal_nome: 'Gameplay Total' })]),
      listar_canal: vi.fn(async () => [item('a1', 45), item('a2', 61), item('a3', 600)]),
    }
    const { deps } = deps_ytdlp(youtube)
    const { tema, busca } = nova_busca('ytdlp', { ...tema_base, termos: { pt: ['x'] } })
    await criar_manipulador_descobrir_canais(deps)(apoio(busca.id).a)

    const candidatos = radar.listar_candidatos(tema.id)
    expect(candidatos.map((c) => c.canal_yt_id)).toEqual(['A'])
    expect(candidatos[0]).toMatchObject({ inscritos: 5000, parcial: true })
    expect(candidatos[0]!.amostra.map((v) => v.video_id)).toEqual(['a2', 'a3'])
    expect(youtube.listar_canal).toHaveBeenCalledTimes(1)
  })

  it('canal cuja listagem falha fica como candidato sem amostra; limita a 5 canais por termo e idioma e completa só 10 vídeos de cada', async () => {
    const muitos = Array.from({ length: 20 }, (_, i) => video_busca(`C${i}`))
    const youtube = {
      buscar_videos: vi.fn(async () => muitos),
      listar_canal: vi.fn(async (url: string) => {
        if (url.endsWith('C0')) throw new Error('falhou')
        return [item('v1')]
      }),
    }
    const { deps } = deps_ytdlp(youtube)
    const { tema, busca } = nova_busca('ytdlp', { ...tema_base, termos: { pt: ['x'] } })
    await criar_manipulador_descobrir_canais(deps)(apoio(busca.id).a)

    const candidatos = radar.listar_candidatos(tema.id)
    expect(candidatos).toHaveLength(5)
    expect(candidatos.find((c) => c.canal_yt_id === 'C0')!.amostra).toEqual([])
    expect(youtube.listar_canal).toHaveBeenCalledWith(expect.stringContaining('C1'), undefined, 10)
    expect(radar.obter_busca(busca.id)!.estado).toBe('concluida')
  })

  it('falha na busca do yt-dlp termina a busca em erro e repassa o erro', async () => {
    const youtube = { buscar_videos: vi.fn(async () => { throw new ErroOperacional('O YouTube recusou o download.', 'Tente mais tarde.') }), listar_canal: vi.fn() }
    const { deps } = deps_ytdlp(youtube)
    const { busca } = nova_busca('ytdlp')
    await expect(criar_manipulador_descobrir_canais(deps)(apoio(busca.id).a)).rejects.toThrow('O YouTube recusou o download.')
    expect(radar.obter_busca(busca.id)).toMatchObject({ estado: 'erro', erro: 'O YouTube recusou o download.' })
  })
})

describe('dependências padrão da descoberta', () => {
  const chave_do = (valor: string | null) => ({ valor: async () => ({ valor, origem: 'banco' as const }) })

  it('a api pode ser assíncrona (a chave é lida do repositório na hora da busca)', async () => {
    const api = api_falsa([canal_api('UC1')])
    const { tema, busca } = nova_busca('api')
    await criar_manipulador_descobrir_canais(deps_api(api, { api: async () => api }))(apoio(busca.id).a)
    expect(radar.listar_candidatos(tema.id)).toHaveLength(1)
  })

  it('sem chave cadastrada a busca pela API termina em erro pt-BR, sem chamar a rede', async () => {
    const buscar = vi.fn()
    const deps = deps_descobrir_canais_padrao({
      banco: tmp.banco, resolver_workspace: () => 'ws', provedores: chave_do(null), youtube: () => ({ buscar_videos: vi.fn(), listar_canal: vi.fn() }),
      fetch: buscar as unknown as typeof fetch,
    })
    const { busca } = nova_busca('api')
    await expect(criar_manipulador_descobrir_canais(deps)(apoio(busca.id).a)).rejects.toThrow('Cadastre a API key do YouTube em Configurações.')
    expect(buscar).not.toHaveBeenCalled()
    expect(radar.obter_busca(busca.id)).toMatchObject({ estado: 'erro', erro: 'Cadastre a API key do YouTube em Configurações.' })
  })

  it('com chave, a api manda a chave no cabeçalho e soma o consumo na cota do dia', async () => {
    const chamadas: { chave: string | null }[] = []
    const fetch_falso = (async (_url: unknown, init?: RequestInit) => {
      chamadas.push({ chave: new Headers(init?.headers).get('x-goog-api-key') })
      return new Response(JSON.stringify({ items: [] }), { status: 200 })
    }) as typeof fetch
    const deps = deps_descobrir_canais_padrao({
      banco: tmp.banco, resolver_workspace: () => 'ws', provedores: chave_do('AIzaChave_123456'), youtube: () => ({ buscar_videos: vi.fn(), listar_canal: vi.fn() }),
      fetch: fetch_falso, agora: () => AGORA,
    })
    await (await deps.api()).buscar_videos({ termo: 'x', idioma: 'pt', publicado_apos: dia(90) })
    expect(chamadas).toEqual([{ chave: 'AIzaChave_123456' }])
    expect(criar_cota({ banco: tmp.banco, agora: () => AGORA }).saldo().buscas.usado).toBe(1)
  })

  it('o yt-dlp só é montado quando a busca o usa', async () => {
    const montar = vi.fn(() => ({ buscar_videos: vi.fn(async () => []), listar_canal: vi.fn() }))
    const deps = deps_descobrir_canais_padrao({ banco: tmp.banco, resolver_workspace: () => 'ws', provedores: chave_do(null), youtube: montar })
    expect(montar).not.toHaveBeenCalled()
    await deps.youtube.buscar_videos('termo', 30)
    expect(montar).toHaveBeenCalledTimes(1)
  })
})
