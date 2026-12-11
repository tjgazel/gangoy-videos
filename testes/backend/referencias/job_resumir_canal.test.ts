// estudar-referencias · 3.2 · Job `resumir_canal` (ficha do canal pelo LLM local) e o disparo
// depois do último `estudar_video` dos vídeos selecionados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { criar_referencias, type Referencias } from '../../../backend/referencias/referencias'
import { definir_config } from '../../../backend/nucleo/banco'
import { modelo_do_sistema } from '../../../backend/ollama/modelo_sistema'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import { criar_job, listar_jobs, type Job } from '../../../backend/fila/fila_jobs'
import type { ExecutorJobs } from '../../../backend/fila/executor_jobs'
import type { FichaVideo } from '../../../compartilhado/contratos/referencias'
import {
  criar_ao_concluir_estudo, criar_manipulador_resumir_canal, deps_resumir_canal_padrao, referencia_resumir_canal, type DepsResumirCanal,
} from '../../../backend/referencias/job_resumir_canal'

let tmp: BancoTemporario
let refs: Referencias
let ref_id: string

beforeEach(() => {
  tmp = banco_temporario()
  refs = criar_referencias({ banco: tmp.banco })
  ref_id = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@canal', nome: 'Canal X' }).id
  refs.gravar_videos(ref_id, ['a', 'b', 'c', 'd'].map((id) => ({ id, titulo: id, duracao_s: 60, views: 10, publicado_em: null })))
  refs.definir_selecao(ref_id, ['a', 'b', 'c'])
})
afterEach(() => tmp.fechar())

function ficha(m: Partial<FichaVideo['medidos']>): FichaVideo {
  return {
    medidos: {
      duracao_s: 60, planos: 30, duracao_media_plano_s: 2, cortes_por_minuto: 29, palavras_por_minuto: 150,
      idioma: 'pt', lufs: -14, silencio_percentual: 5, trilha_percentual: 20, ...m,
    },
    descritos: {
      estilo_visual: 'cartoon 2D', personagem_fixo: true, texto_na_tela: 'nenhum', paleta: 'azul', estrutura: 'gancho, virada',
      gancho: null, primeira_virada: null, tom: 'misterioso', transicoes: 'cortes secos',
    },
    fala_medida: true,
    licoes: ['l1'],
    como_reproduzir: 'x',
    quadros: [],
  }
}

const resposta = (obj: unknown) => ({ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } })
const CANAL_LLM = { padrao: ['narração grave'], variacoes: ['paleta muda'], licoes: ['corte a cada 2 s'] }

function deps_base(extra: Partial<DepsResumirCanal> = {}): DepsResumirCanal {
  return {
    referencias: refs,
    chat: vi.fn(async () => resposta(CANAL_LLM)),
    modelo: vi.fn(() => 'modelo-x'),
    ...extra,
  }
}

function apoio(): ApoioJob {
  return { job: { id: 'j1' } as Job, parametros: { referencia_id: ref_id }, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() }
}

function estudar_tres(): void {
  refs.gravar_ficha_video(ref_id, 'a', ficha({ cortes_por_minuto: 20, palavras_por_minuto: 120, duracao_s: 60, lufs: -14 }))
  refs.gravar_ficha_video(ref_id, 'b', ficha({ cortes_por_minuto: 30, palavras_por_minuto: 150, duracao_s: 90, lufs: null }))
  refs.gravar_ficha_video(ref_id, 'c', ficha({ cortes_por_minuto: 40, palavras_por_minuto: null, duracao_s: 120, lufs: -16 }))
}

describe('job resumir_canal', () => {
  // vozes-das-referencias · 2.2 · Perfil do narrador do canal (design D4).
  it('grava o perfil do narrador do canal a partir das fichas dos vídeos', async () => {
    const perfil = (altura_hz: number, genero: 'masculino' | 'feminino' = 'masculino'): NonNullable<FichaVideo['narrador']> => ({
      genero, faixa_etaria: 'adulto', altura_hz, variacao_st: 3, ppm_fala: 150, tom: 'grave', sotaque: 'brasileiro', timbre: null, trechos: 5,
    })
    refs.gravar_ficha_video(ref_id, 'a', { ...ficha({}), narrador: perfil(110) })
    refs.gravar_ficha_video(ref_id, 'b', { ...ficha({}), narrador: perfil(124) })
    refs.gravar_ficha_video(ref_id, 'c', { ...ficha({}), narrador: perfil(205, 'feminino') })
    await criar_manipulador_resumir_canal(deps_base())(apoio())
    expect(refs.obter(ref_id)!.ficha_canal!.narrador).toEqual({
      genero: 'masculino', faixa_etaria: 'adulto', altura_hz: 117, variacao_st: 3, ppm_fala: 150, tom: 'grave', sotaque: 'brasileiro', videos: 2,
    })
  })

  it('sem nenhum perfil nas fichas, o narrador do canal fica nulo', async () => {
    estudar_tres()
    await criar_manipulador_resumir_canal(deps_base())(apoio())
    expect(refs.obter(ref_id)!.ficha_canal!.narrador).toBeNull()
  })

  it('sem modelo do sistema: erro com a sugestão e nenhum pedido; com modelo gravado, as deps o devolvem', async () => {
    definir_config(tmp.banco, 'ollama_modelo', '')
    estudar_tres()
    const deps = deps_base({ modelo: () => modelo_do_sistema(tmp.banco) })
    await expect(criar_manipulador_resumir_canal(deps)(apoio())).rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(deps.chat).not.toHaveBeenCalled()
    definir_config(tmp.banco, 'ollama_modelo', 'modelo-y')
    expect(deps_resumir_canal_padrao({ banco: tmp.banco, chat: vi.fn() }).modelo()).toBe('modelo-y')
  })

  it('canal resumido: médias das 3 fichas, ficha gravada e estado estudada', async () => {
    refs.gravar_ficha_video(ref_id, 'a', ficha({ cortes_por_minuto: 20, palavras_por_minuto: 120 }))
    refs.gravar_ficha_video(ref_id, 'b', ficha({ cortes_por_minuto: 30, palavras_por_minuto: 150 }))
    refs.gravar_ficha_video(ref_id, 'c', ficha({ cortes_por_minuto: 40, palavras_por_minuto: 180 }))
    const deps = deps_base()
    await criar_manipulador_resumir_canal(deps)(apoio())
    const r = refs.obter(ref_id)!
    expect(r.estado).toBe('estudada')
    expect(r.ficha_canal).toEqual({
      padrao: ['narração grave'],
      variacoes: ['paleta muda'],
      licoes: ['corte a cada 2 s'],
      medias: { duracao_s: 60, cortes_por_minuto: 30, palavras_por_minuto: 150, lufs: -14 },
      narrador: null,
    })
    const pedido = (deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama
    expect(pedido.model).toBe('modelo-x')
    expect(pedido.format).toBe('json')
    expect(pedido.think).toBe(false)
  })

  it('ignora nulos nas médias', async () => {
    estudar_tres()
    await criar_manipulador_resumir_canal(deps_base())(apoio())
    expect(refs.obter(ref_id)!.ficha_canal!.medias).toEqual({
      duracao_s: 90, cortes_por_minuto: 30, palavras_por_minuto: 135, lufs: -15,
    })
  })

  it('média nula quando nenhuma ficha tem o valor', async () => {
    for (const v of ['a', 'b', 'c']) refs.gravar_ficha_video(ref_id, v, ficha({ palavras_por_minuto: null, lufs: null }))
    await criar_manipulador_resumir_canal(deps_base())(apoio())
    const m = refs.obter(ref_id)!.ficha_canal!.medias
    expect(m.palavras_por_minuto).toBeNull()
    expect(m.lufs).toBeNull()
  })

  it('só as fichas dos selecionados entram', async () => {
    estudar_tres()
    refs.gravar_ficha_video(ref_id, 'd', ficha({ cortes_por_minuto: 1000, palavras_por_minuto: 1000, duracao_s: 1000, lufs: 0 }))
    const deps = deps_base()
    await criar_manipulador_resumir_canal(deps)(apoio())
    expect(refs.obter(ref_id)!.ficha_canal!.medias.cortes_por_minuto).toBe(30)
    const pedido = (deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama
    expect(pedido.messages[0].content).not.toContain('1000')
  })

  it('JSON inválido na 1ª tentativa: pede de novo e grava', async () => {
    estudar_tres()
    const chat = vi.fn().mockResolvedValueOnce(resposta('não é json')).mockResolvedValueOnce(resposta(CANAL_LLM))
    await criar_manipulador_resumir_canal(deps_base({ chat }))(apoio())
    expect(chat).toHaveBeenCalledTimes(2)
    expect(refs.obter(ref_id)!.estado).toBe('estudada')
  })

  it('JSON inválido duas vezes: erro em pt-BR e sem ficha', async () => {
    estudar_tres()
    const chat = vi.fn(async () => resposta('não é json'))
    await expect(criar_manipulador_resumir_canal(deps_base({ chat }))(apoio())).rejects.toThrow()
    expect(chat).toHaveBeenCalledTimes(2)
    const r = refs.obter(ref_id)!
    expect(r.estado).toBe('erro')
    expect(r.erro).toMatch(/ficha do canal/)
    expect(r.ficha_canal).toBeNull()
  })
})

describe('disparo do resumir_canal', () => {
  function executor_fake(): ExecutorJobs & { enfileirar: ReturnType<typeof vi.fn> } {
    return { enfileirar: vi.fn((pedido) => criar_job(tmp.banco, pedido)) } as unknown as ExecutorJobs & {
      enfileirar: ReturnType<typeof vi.fn>
    }
  }
  const jobs_resumo = () => listar_jobs(tmp.banco).filter((j) => j.nome === 'resumir_canal')

  it('com 3 selecionados, o 2º não enfileira e o 3º enfileira uma vez', async () => {
    const executor = executor_fake()
    const ao_concluir = criar_ao_concluir_estudo({ banco: tmp.banco, referencias: refs, obter_executor: () => executor })
    refs.gravar_ficha_video(ref_id, 'a', ficha({}))
    await ao_concluir(ref_id, 'a')
    refs.gravar_ficha_video(ref_id, 'b', ficha({}))
    await ao_concluir(ref_id, 'b')
    expect(executor.enfileirar).not.toHaveBeenCalled()
    refs.gravar_ficha_video(ref_id, 'c', ficha({}))
    await ao_concluir(ref_id, 'c')
    expect(executor.enfileirar).toHaveBeenCalledTimes(1)
    const job = jobs_resumo()[0]
    expect(job.referencia).toBe(referencia_resumir_canal(ref_id))
    expect(job.projeto_id).toBeNull()
    expect(JSON.parse(job.parametros!)).toEqual({ referencia_id: ref_id })
  })

  it('não duplica se já houver um resumir_canal pendente da referência', async () => {
    const executor = executor_fake()
    const ao_concluir = criar_ao_concluir_estudo({ banco: tmp.banco, referencias: refs, obter_executor: () => executor })
    estudar_tres()
    await ao_concluir(ref_id, 'c')
    await ao_concluir(ref_id, 'c')
    expect(executor.enfileirar).toHaveBeenCalledTimes(1)
    expect(jobs_resumo()).toHaveLength(1)
  })
})
