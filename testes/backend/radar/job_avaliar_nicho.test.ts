// descobrir-canais · 4.5 · Job `avaliar_nicho` (spec radar-nichos: "Parecer da IA local"). Ollama
// simulado; o parecer vai para a última busca concluída e uma falha não mexe na busca nem no painel.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import { definir_config } from '../../../backend/nucleo/banco'
import { modelo_do_sistema } from '../../../backend/ollama/modelo_sistema'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { criar_manipulador_avaliar_nicho, deps_avaliar_nicho_padrao, referencia_avaliar_nicho, type DepsAvaliarNicho } from '../../../backend/radar/job_avaliar_nicho'
import { criar_radar, type Radar } from '../../../backend/radar/radar'
import type { Busca, Parecer, Tema } from '../../../compartilhado/contratos/radar'

let tmp: BancoTemporario
let radar: Radar
let tema: Tema
let busca: Busca

const PAINEL = { pt: { canais: 12, novos: 3, pequenos_em_alta: 2, mediana_views: 900, concentracao: 0.5, fatia_dark: 0.4 } }
const PARECER: Parecer = {
  oportunidade: 'alta', saturacao: 'media', riscos: ['Concentração em poucos canais'],
  angulos: ['Casos pouco conhecidos', 'Linha do tempo', 'Mitos desmentidos'], resumo: 'Nicho com espaço para canais pequenos.',
}

beforeEach(() => {
  tmp = banco_temporario()
  radar = criar_radar({ banco: tmp.banco, resolver_workspace: () => mkdtempSync(path.join(tmpdir(), 'gangoy-radar-')) })
  tema = radar.criar_tema({ nome: 'Mistérios', palavras_chave: ['a'], exclusoes: [], idiomas: ['pt', 'en'] })
  busca = radar.criar_busca(tema.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
  for (let i = 0; i < 12; i++) {
    radar.gravar_candidato(tema.id, busca.id, {
      canal_yt_id: `UC${i}`, nome: `Canal ${i}`, url: `https://www.youtube.com/channel/UC${i}`, idioma: 'pt', pais: 'BR',
      inscritos: 1000 + i, views_total: 5000, num_videos: 10, criado_no_youtube: '2026-01-01T00:00:00Z',
      amostra: [1, 2, 3, 4].map((n) => ({ video_id: `v${i}${n}`, titulo: `Título ${i}-${n}`, views: 10, publicado_em: '2026-11-01T00:00:00Z', duracao_s: 600, thumbnail: null })),
      nota: 10 + i, componentes: null, parcial: false,
    })
  }
  busca = radar.concluir_busca(busca.id, { estado: 'concluida', custo_real: null, painel: PAINEL })
})
afterEach(() => tmp.fechar())

const resposta = (obj: unknown) => ({ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } })

function deps_base(extra: Partial<DepsAvaliarNicho> = {}): DepsAvaliarNicho {
  return { radar, chat: vi.fn(async () => resposta(PARECER)), modelo: vi.fn(() => 'texto'), agora: () => Date.parse('2026-12-10T00:00:00Z'), ...extra }
}

function apoio(parametros: unknown = { tema_id: tema.id }): ApoioJob {
  return { job: { id: 'j1' } as Job, parametros, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() }
}

describe('job avaliar_nicho', () => {
  it('grava o parecer válido na última busca concluída, sem mexer no painel', async () => {
    await criar_manipulador_avaliar_nicho(deps_base())(apoio())
    const b = radar.obter_busca(busca.id)!
    expect(b.parecer).toEqual(PARECER)
    expect(b.painel).toEqual(PAINEL)
    expect(b.estado).toBe('concluida')
  })

  it('o prompt leva o painel e só os 10 melhores candidatos do idioma, com veredito e 3 títulos', async () => {
    const triado = radar.listar_candidatos(tema.id)[0]
    radar.gravar_triagem(triado.id, { veredito: 'sim', tem_rosto: false, estilo: 'animação', motivo: 'sem rosto' })
    const deps = deps_base()
    await criar_manipulador_avaliar_nicho(deps)(apoio())
    const pedido = (deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama
    const prompt = pedido.messages[0].content
    expect(prompt).toContain('"fatia_dark":0.4')
    expect(prompt).toContain('Canal 11')
    expect(prompt).toContain('Canal 2')
    expect(prompt).not.toContain('Canal 1"')
    expect(prompt).not.toContain('Canal 0"')
    expect(prompt).toContain('"veredito":"sim"')
    expect(prompt).toContain('Título 11-1')
    expect(prompt).not.toContain('Título 11-4')
  })

  it('candidatos descartados ficam fora do prompt', async () => {
    const melhor = radar.listar_candidatos(tema.id)[0]
    radar.definir_estado_candidato(melhor.id, 'descartado')
    const deps = deps_base()
    await criar_manipulador_avaliar_nicho(deps)(apoio())
    const prompt = ((deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama).messages[0].content
    expect(prompt).not.toContain('Canal 11')
  })

  it('JSON inválido duas vezes: erro, busca concluída com painel e sem parecer', async () => {
    const chat = vi.fn(async () => resposta({ oportunidade: 'enorme' }))
    await expect(criar_manipulador_avaliar_nicho(deps_base({ chat }))(apoio())).rejects.toThrow(/parecer/i)
    expect(chat).toHaveBeenCalledTimes(2)
    const b = radar.obter_busca(busca.id)!
    expect(b.estado).toBe('concluida')
    expect(b.painel).toEqual(PAINEL)
    expect(b.parecer).toBeNull()
  })

  it('parecer inválido na 1ª tentativa e válido na 2ª: grava', async () => {
    const chat = vi.fn().mockResolvedValueOnce(resposta({ ...PARECER, angulos: ['só um'] })).mockResolvedValueOnce(resposta(PARECER))
    await criar_manipulador_avaliar_nicho(deps_base({ chat }))(apoio())
    expect(radar.obter_busca(busca.id)!.parecer).toEqual(PARECER)
  })

  it('sem modelo do sistema: erro com a sugestão e nenhum pedido; com modelo gravado, as deps o devolvem', async () => {
    definir_config(tmp.banco, 'ollama_modelo', '')
    const deps = deps_base({ modelo: () => modelo_do_sistema(tmp.banco) })
    await expect(criar_manipulador_avaliar_nicho(deps)(apoio())).rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(deps.chat).not.toHaveBeenCalled()
    definir_config(tmp.banco, 'ollama_modelo', 'modelo-x')
    expect(deps_avaliar_nicho_padrao({ banco: tmp.banco, resolver_workspace: () => '', chat: deps.chat }).modelo()).toBe('modelo-x')
  })

  it('tema sem busca concluída, tema inexistente ou sem parâmetro: erro em pt-BR', async () => {
    const outro = radar.criar_tema({ nome: 'Outro', palavras_chave: ['a'], exclusoes: [], idiomas: ['pt'] })
    await expect(criar_manipulador_avaliar_nicho(deps_base())(apoio({ tema_id: outro.id }))).rejects.toThrow(/busca concluída/)
    await expect(criar_manipulador_avaliar_nicho(deps_base())(apoio({ tema_id: 'x' }))).rejects.toThrow(/não foi encontrado/)
    await expect(criar_manipulador_avaliar_nicho(deps_base())(apoio({}))).rejects.toThrow(/tema/)
  })

  it('referência do job na fila', () => {
    expect(referencia_avaliar_nicho('t1')).toBe('radar:t1')
  })
})
