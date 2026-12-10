// descobrir-canais · 4.1 · Job `gerar_termos` (spec radar-nichos: "Termos de busca sugeridos e
// revisados"): a IA local sugere os termos, o tema os guarda e nenhuma busca nasce. Ollama simulado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import { criar_radar, type Radar } from '../../../backend/radar/radar'
import { criar_manipulador_gerar_termos, deps_gerar_termos_padrao, type DepsGerarTermos } from '../../../backend/radar/job_gerar_termos'
import { definir_config } from '../../../backend/nucleo/banco'
import { modelo_do_sistema } from '../../../backend/ollama/modelo_sistema'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type { Tema } from '../../../compartilhado/contratos/radar'

let tmp: BancoTemporario
let radar: Radar
let tema: Tema

beforeEach(() => {
  tmp = banco_temporario()
  radar = criar_radar({ banco: tmp.banco, resolver_workspace: () => mkdtempSync(path.join(tmpdir(), 'gangoy-radar-')) })
  tema = radar.criar_tema({
    nome: 'Mistérios históricos',
    palavras_chave: ['mistério', 'história'],
    exclusoes: ['gameplay'],
    idiomas: ['pt', 'en'],
    termos: { pt: ['termo antigo'] },
  })
})
afterEach(() => tmp.fechar())

const resposta = (obj: unknown) => ({ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } })
const cinco = (p: string) => Array.from({ length: 5 }, (_, i) => `${p} ${i + 1}`)

function deps_base(extra: Partial<DepsGerarTermos> = {}): DepsGerarTermos {
  return {
    radar,
    chat: vi.fn(async () => resposta({ pt: cinco('mistério'), en: cinco('mystery') })),
    modelo: vi.fn(() => 'texto'),
    ...extra,
  }
}

function apoio(parametros: unknown = { tema_id: tema.id }): ApoioJob {
  return { job: { id: 'j1' } as Job, parametros, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() }
}

describe('job gerar_termos', () => {
  it('grava 5 termos por idioma no tema e não cria busca', async () => {
    await criar_manipulador_gerar_termos(deps_base())(apoio())
    const t = radar.obter_tema(tema.id)!
    expect(t.termos).toEqual({ pt: cinco('mistério'), en: cinco('mystery') })
    expect(radar.listar_buscas(tema.id)).toEqual([])
  })

  it('manda palavras-chave, exclusões e idiomas no prompt, em JSON', async () => {
    const deps = deps_base()
    await criar_manipulador_gerar_termos(deps)(apoio())
    const pedido = (deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama
    expect(pedido.format).toBe('json')
    const prompt = pedido.messages[0].content
    expect(prompt).toContain('mistério')
    expect(prompt).toContain('gameplay')
    expect(prompt).toContain('"pt"')
    expect(prompt).toContain('"en"')
  })

  it('JSON inválido na 1ª tentativa: nova tentativa com o erro e grava', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(resposta('não é json'))
      .mockResolvedValueOnce(resposta({ pt: cinco('a'), en: cinco('b') }))
    await criar_manipulador_gerar_termos(deps_base({ chat }))(apoio())
    expect(chat).toHaveBeenCalledTimes(2)
    expect(radar.obter_tema(tema.id)!.termos.pt).toEqual(cinco('a'))
  })

  it('formato fora do esperado duas vezes: erro em pt-BR e termos antigos preservados', async () => {
    const chat = vi.fn(async () => resposta({ pt: ['só um'], en: cinco('b') }))
    await expect(criar_manipulador_gerar_termos(deps_base({ chat }))(apoio())).rejects.toThrow(/termos/i)
    expect(chat).toHaveBeenCalledTimes(2)
    expect(radar.obter_tema(tema.id)!.termos).toEqual({ pt: ['termo antigo'] })
  })

  it('sem modelo do sistema: erro com a sugestão e nenhum pedido; com modelo gravado, as deps o devolvem', async () => {
    definir_config(tmp.banco, 'ollama_modelo', '')
    const deps = deps_base({ modelo: () => modelo_do_sistema(tmp.banco) })
    await expect(criar_manipulador_gerar_termos(deps)(apoio())).rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(deps.chat).not.toHaveBeenCalled()
    definir_config(tmp.banco, 'ollama_modelo', 'modelo-x')
    expect(deps_gerar_termos_padrao({ banco: tmp.banco, resolver_workspace: () => '', chat: deps.chat }).modelo()).toBe('modelo-x')
  })

  it('tema inexistente ou parâmetros sem tema: erro em pt-BR', async () => {
    await expect(criar_manipulador_gerar_termos(deps_base())(apoio({ tema_id: 'x' }))).rejects.toThrow(/não foi encontrado/)
    await expect(criar_manipulador_gerar_termos(deps_base())(apoio({}))).rejects.toThrow(/tema/)
  })
})
