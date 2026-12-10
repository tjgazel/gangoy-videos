// descobrir-canais · 4.6 · Encadeamento dos jobs do radar (spec radar-nichos: "Triagem automática e
// avulsa", cenário "Os 15 melhores por idioma", e "Parecer da IA local", disparo; design D8).
// Executor falso gravando na fila real; banco com as migrações reais.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { ExecutorJobs } from '../../../backend/fila/executor_jobs'
import { criar_job, listar_jobs, type Job } from '../../../backend/fila/fila_jobs'
import {
  encadear_descobrir_canais, encadear_triar_canal, enfileirar_parecer, enfileirar_triagem, TRIAGENS_POR_IDIOMA,
} from '../../../backend/radar/encadeamento'
import { referencia_avaliar_nicho } from '../../../backend/radar/job_avaliar_nicho'
import { referencia_triar_canal } from '../../../backend/radar/job_triar_canal'
import { criar_manipuladores } from '../../../backend/fila/manipuladores_jobs'
import type { Relogio } from '../../../backend/nucleo/relogio'
import { criar_radar, type DadosCandidato, type Radar } from '../../../backend/radar/radar'
import type { IdiomaRadar, Triagem } from '../../../compartilhado/contratos/radar'

const AGORA = Date.parse('2026-12-10T12:00:00.000Z')
const TRIAGEM: Triagem = { veredito: 'sim', tem_rosto: false, estilo: 'animação', motivo: 'Sem apresentador.' }

let tmp: BancoTemporario
let radar: Radar
let executor: ExecutorJobs & { enfileirar: ReturnType<typeof vi.fn> }

beforeEach(() => {
  tmp = banco_temporario()
  radar = criar_radar({ banco: tmp.banco, resolver_workspace: () => 'workspace-falso' })
  executor = { enfileirar: vi.fn((pedido) => criar_job(tmp.banco, pedido)) } as unknown as typeof executor
})
afterEach(() => tmp.fechar())

const deps = () => ({ banco: tmp.banco, radar, obter_executor: () => executor, agora: () => AGORA })
const jobs = (nome: string) => listar_jobs(tmp.banco).filter((j) => j.nome === nome)
const parametros = (j: Job) => JSON.parse(j.parametros!) as Record<string, unknown>

function candidato(canal_yt_id: string, idioma: IdiomaRadar, nota: number): DadosCandidato {
  return {
    canal_yt_id, nome: `Canal ${canal_yt_id}`, url: `https://www.youtube.com/channel/${canal_yt_id}`, idioma, pais: null,
    inscritos: 1000, views_total: 50_000, num_videos: 12, criado_no_youtube: '2026-01-01T00:00:00Z',
    amostra: [{ video_id: `${canal_yt_id}-v1`, titulo: 'Vídeo', views: 100, publicado_em: '2026-12-01T00:00:00Z', duracao_s: 600, thumbnail: 'https://i.ytimg.com/vi/x/hqdefault.jpg' }],
    nota, componentes: null, parcial: false,
  }
}

function nova_busca(pt: number, en: number) {
  const tema = radar.criar_tema({ nome: 'Mistérios', palavras_chave: ['mistério'], exclusoes: [], idiomas: ['pt', 'en'], termos: { pt: ['a'], en: ['b'] } })
  const busca = radar.criar_busca(tema.id, { termos: tema.termos, fonte: 'api', custo_estimado: null })
  for (let i = 0; i < pt; i++) radar.gravar_candidato(tema.id, busca.id, candidato(`pt${i}`, 'pt', 100 - i))
  for (let i = 0; i < en; i++) radar.gravar_candidato(tema.id, busca.id, candidato(`en${i}`, 'en', 100 - i))
  radar.concluir_busca(busca.id, { estado: 'concluida', custo_real: null, painel: { pt: { canais: pt, fatia_dark: null } } })
  return { tema, busca }
}

function apoio(job_id: string, parametros: unknown, abortado = false): ApoioJob {
  const controle = new AbortController()
  if (abortado) controle.abort()
  return { job: { id: job_id } as Job, parametros, signal: controle.signal, url_comfyui: null, reportar: vi.fn() }
}

describe('fim da busca (descobrir_canais)', () => {
  it('enfileira os 15 melhores de pt e os 10 de en, cada um com a busca nos parâmetros', async () => {
    const { tema, busca } = nova_busca(20, 10)
    const base = vi.fn(async () => {})
    await encadear_descobrir_canais(base, deps())(apoio('j0', { busca_id: busca.id }))
    expect(base).toHaveBeenCalledTimes(1)
    const triagens = jobs('triar_canal')
    expect(triagens).toHaveLength(25)
    const por_idioma = (i: IdiomaRadar) => triagens.filter((j) => radar.obter_candidato(String(parametros(j).candidato_id))!.idioma === i)
    expect(por_idioma('pt')).toHaveLength(TRIAGENS_POR_IDIOMA)
    expect(por_idioma('en')).toHaveLength(10)
    // Os de maior nota: pt0..pt14 (pt15..pt19 ficam de fora).
    const canais_pt = por_idioma('pt').map((j) => radar.obter_candidato(String(parametros(j).candidato_id))!.canal_yt_id).sort()
    expect(canais_pt).toEqual(Array.from({ length: 15 }, (_, i) => `pt${i}`).sort())
    const j = triagens[0]
    expect(j).toMatchObject({ prioridade: 'batch', projeto_id: null })
    expect(parametros(j).busca_id).toBe(busca.id)
    expect(j.referencia).toBe(referencia_triar_canal(tema.id, radar.obter_candidato(String(parametros(j).candidato_id))!.canal_yt_id))
    expect(jobs('avaliar_nicho')).toHaveLength(0)
  })

  it('pula quem não tem thumbnail na amostra: não há o que triar', async () => {
    const { tema, busca } = nova_busca(0, 0)
    const sem_thumb = { ...candidato('SEMTHUMB', 'pt', 99), amostra: [] }
    radar.gravar_candidato(tema.id, busca.id, sem_thumb)
    radar.gravar_candidato(tema.id, busca.id, candidato('COMTHUMB', 'pt', 50))
    await encadear_descobrir_canais(async () => {}, deps())(apoio('j0', { busca_id: busca.id }))
    expect(jobs('triar_canal').map((j) => j.referencia)).toEqual([referencia_triar_canal(tema.id, 'COMTHUMB')])
  })

  it('pula descartados e quem já tem triagem', async () => {
    const { tema, busca } = nova_busca(3, 0)
    const [c0, c1] = radar.listar_candidatos(tema.id)
    radar.gravar_triagem(c0.id, TRIAGEM)
    radar.definir_estado_candidato(c1.id, 'descartado')
    await encadear_descobrir_canais(async () => {}, deps())(apoio('j0', { busca_id: busca.id }))
    expect(jobs('triar_canal').map((j) => parametros(j).candidato_id)).toEqual([radar.listar_candidatos(tema.id)[2].id])
  })

  it('sem nenhum candidato para triar, enfileira o parecer direto', async () => {
    const { tema, busca } = nova_busca(0, 0)
    await encadear_descobrir_canais(async () => {}, deps())(apoio('j0', { busca_id: busca.id }))
    expect(jobs('triar_canal')).toHaveLength(0)
    const parecer = jobs('avaliar_nicho')
    expect(parecer).toHaveLength(1)
    expect(parecer[0].referencia).toBe(referencia_avaliar_nicho(tema.id))
    expect(parametros(parecer[0])).toEqual({ tema_id: tema.id })
  })

  it('busca que termina em erro não enfileira nada', async () => {
    const { busca } = nova_busca(3, 3)
    const base = vi.fn(async () => { throw new Error('cota') })
    await expect(encadear_descobrir_canais(base, deps())(apoio('j0', { busca_id: busca.id }))).rejects.toThrow('cota')
    expect(listar_jobs(tmp.banco)).toHaveLength(0)
  })
})

describe('fim da triagem (triar_canal)', () => {
  function enfileirar_todas(tema_id: string, busca_id: string): Job[] {
    return radar.listar_candidatos(tema_id).map((c) => enfileirar_triagem({ banco: tmp.banco, executor, candidato: c, busca_id }).job)
  }

  it('só o último da busca recalcula a fatia dark e enfileira o parecer', async () => {
    const { tema, busca } = nova_busca(2, 0)
    const [a, b] = enfileirar_todas(tema.id, busca.id)
    const [ca, cb] = radar.listar_candidatos(tema.id)
    const base = vi.fn(async () => {})
    const encadeado = encadear_triar_canal(base, deps())

    radar.gravar_triagem(ca.id, TRIAGEM)
    await encadeado(apoio(a.id, parametros(a)))
    expect(jobs('avaliar_nicho')).toHaveLength(0) // o outro ainda está pendente
    expect(radar.obter_busca(busca.id)!.painel).toEqual({ pt: { canais: 2, fatia_dark: null } })

    tmp.banco.prepare("UPDATE jobs SET status = 'concluido' WHERE id = ?").run(a.id)
    radar.gravar_triagem(cb.id, { ...TRIAGEM, veredito: 'nao' })
    await encadeado(apoio(b.id, parametros(b)))
    expect(jobs('avaliar_nicho')).toHaveLength(1)
    expect(parametros(jobs('avaliar_nicho')[0])).toEqual({ tema_id: tema.id })
    const painel = radar.obter_busca(busca.id)!.painel as { pt: { fatia_dark: number }; en: { canais: number } }
    expect(painel.pt.fatia_dark).toBe(0.5)
    expect(painel.en.canais).toBe(0)
    expect(radar.obter_busca(busca.id)!.estado).toBe('concluida')
    expect(base).toHaveBeenCalledTimes(2)
  })

  it('triagem que falha ainda fecha a cadeia, mas cancelada não', async () => {
    const { tema, busca } = nova_busca(1, 0)
    const [a] = enfileirar_todas(tema.id, busca.id)
    const falha = encadear_triar_canal(async () => { throw new Error('sem modelo') }, deps())
    await expect(falha(apoio(a.id, parametros(a), true))).rejects.toThrow('sem modelo')
    expect(jobs('avaliar_nicho')).toHaveLength(0)
    await expect(falha(apoio(a.id, parametros(a)))).rejects.toThrow('sem modelo')
    expect(jobs('avaliar_nicho')).toHaveLength(1)
  })

  it('"Avaliar" avulso (sem busca nos parâmetros) não dispara o parecer', async () => {
    const { tema } = nova_busca(1, 0)
    const [c] = radar.listar_candidatos(tema.id)
    const { job } = enfileirar_triagem({ banco: tmp.banco, executor, candidato: c })
    expect(parametros(job)).toEqual({ candidato_id: c.id })
    await encadear_triar_canal(async () => {}, deps())(apoio(job.id, parametros(job)))
    expect(jobs('avaliar_nicho')).toHaveLength(0)
  })
})

describe('enfileirar_triagem e enfileirar_parecer', () => {
  it('não duplica triagem nem parecer já na fila', () => {
    const { tema } = nova_busca(1, 0)
    const [c] = radar.listar_candidatos(tema.id)
    const primeira = enfileirar_triagem({ banco: tmp.banco, executor, candidato: c })
    const segunda = enfileirar_triagem({ banco: tmp.banco, executor, candidato: c })
    expect(primeira.novo).toBe(true)
    expect(segunda).toMatchObject({ novo: false, job: { id: primeira.job.id } })
    const p1 = enfileirar_parecer({ banco: tmp.banco, executor, tema_id: tema.id })
    const p2 = enfileirar_parecer({ banco: tmp.banco, executor, tema_id: tema.id })
    expect(p2.id).toBe(p1.id)
    expect(listar_jobs(tmp.banco)).toHaveLength(2)
  })
})

describe('registro dos jobs do radar', () => {
  const NOMES = ['gerar_termos', 'descobrir_canais', 'triar_canal', 'avaliar_nicho']
  const base = () => ({ banco: tmp.banco, relogio: { agora: () => AGORA } as Relogio, url_ollama: 'http://127.0.0.1:1', obter_executor: () => executor as unknown as ExecutorJobs })

  it('registra os 4 jobs quando as dependências do radar chegam', () => {
    const registro = criar_manipuladores({
      ...base(),
      deps_radar: { resolver_workspace: () => 'ws', provedores: { valor: async () => ({ valor: null, origem: 'nenhuma' as const }) }, youtube: () => { throw new Error('não deve montar') } },
    })
    for (const nome of NOMES) expect(registro[nome as keyof typeof registro], nome).toBeTypeOf('function')
  })

  it('sem as dependências do radar, nenhum job do radar é registrado', () => {
    const registro = criar_manipuladores(base())
    for (const nome of NOMES) expect(registro).not.toHaveProperty(nome)
  })

  it('a descoberta registrada lê a chave no repositório: sem chave, termina em erro e não enfileira nada', async () => {
    const { busca } = nova_busca(2, 0)
    const registro = criar_manipuladores({
      ...base(),
      deps_radar: { resolver_workspace: () => 'ws', provedores: { valor: async () => ({ valor: null, origem: 'nenhuma' as const }) }, youtube: () => ({ buscar_videos: async () => [], listar_canal: async () => [] }) },
    })
    await expect(registro.descobrir_canais!(apoio('j0', { busca_id: busca.id }))).rejects.toThrow('Cadastre a API key do YouTube')
    expect(listar_jobs(tmp.banco)).toHaveLength(0)
  })
})
