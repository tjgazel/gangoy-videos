// formatos · 4.2 · Job `gerar_formato` (chat fake): prompt com as fichas, nova tentativa com o erro, origem medido/ia,
// modelo do sistema em todo pedido; e `POST /api/formatos/gerar`.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { criar_referencias, type Referencias } from '../../../backend/referencias/referencias'
import { criar_formatos } from '../../../backend/formatos/formatos'
import { definir_config } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_manipulador_gerar_formato, deps_gerar_formato_padrao, type DepsGerarFormato } from '../../../backend/formatos/job_gerar_formato'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import { CAMINHOS_FORMATO } from '../../../compartilhado/contratos/formato'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import type { FichaCanal, FichaVideo } from '../../../compartilhado/contratos/referencias'
import { dados_formato_padrao_teste } from '../../apoio/formato_padrao'

let tmp: BancoTemporario
let refs: Referencias
let ref_id: string

function ficha(ppm: number, duracao_s: number, virada: number): FichaVideo {
  return {
    medidos: { duracao_s, planos: 10, duracao_media_plano_s: 3, cortes_por_minuto: 10, palavras_por_minuto: ppm, idioma: 'pt', lufs: null, silencio_percentual: null, trilha_percentual: 30 },
    descritos: {
      estilo_visual: 'cartoon', personagem_fixo: null, texto_na_tela: 'poucas cartelas', paleta: '', estrutura: 'gancho depois virada', gancho: null,
      primeira_virada: { tempo_s: virada, texto: 'x' }, tom: 'misterioso', transicoes: 'cortes secos',
    },
    fala_medida: true, licoes: ['lição do vídeo'], como_reproduzir: '', quadros: [],
  }
}

beforeEach(() => {
  tmp = banco_temporario()
  refs = criar_referencias({ banco: tmp.banco })
  ref_id = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@canal', nome: 'Canal X' }).id
  refs.gravar_videos(ref_id, ['a', 'b'].map((id) => ({ id, titulo: id, duracao_s: 60, views: 1, publicado_em: null })))
  refs.definir_selecao(ref_id, ['a', 'b'])
  refs.gravar_ficha_video(ref_id, 'a', ficha(140, 300, 10))
  refs.gravar_ficha_video(ref_id, 'b', ficha(160, 420, 20))
})
afterEach(() => tmp.fechar())

const resposta = (obj: unknown) => ({ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } })
// A IA devolve tudo; o que foi medido é sobrescrito pelo job.
const DADOS_IA = () => { const d = dados_formato_padrao_teste(); d.tom = 'misterioso e calmo'; d.forma.ppm = 100; return d }

function deps_base(extra: Partial<DepsGerarFormato> = {}): DepsGerarFormato {
  return {
    referencias: refs,
    formatos: criar_formatos({ banco: tmp.banco }),
    chat: vi.fn(async () => resposta(DADOS_IA())),
    modelo: vi.fn(() => 'modelo-x'),
    ...extra,
  }
}

const apoio = (): ApoioJob => ({ job: { id: 'j1' } as Job, parametros: { referencias_ids: [ref_id] }, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() })

describe('job gerar_formato', () => {
  it('grava o formato com origem referencias, medidas e origem_campos medido/ia; o pedido leva o modelo e as fichas', async () => {
    const deps = deps_base()
    await criar_manipulador_gerar_formato(deps)(apoio())
    const f = criar_formatos({ banco: tmp.banco }).listar().find((x) => x.origem === 'referencias')!
    expect(f.referencias_ids).toEqual([ref_id])
    expect(f.nome).toContain('Canal X')
    expect(f.dados.tom).toBe('misterioso e calmo')
    expect(f.dados.forma).toMatchObject({ ppm: 150, duracao_min: 6, promessa_s: 15 })
    expect(f.origem_campos['forma.ppm']).toBe('medido')
    expect(f.origem_campos['forma.duracao_min']).toBe('medido')
    expect(f.origem_campos['forma.promessa_s']).toBe('medido')
    expect(f.origem_campos.tom).toBe('ia')
    expect(Object.keys(f.origem_campos).sort()).toEqual([...CAMINHOS_FORMATO].sort())
    const pedido = (deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama
    expect(pedido.model).toBe('modelo-x')
    expect(pedido.format).toBe('json')
    expect(pedido.messages[0].content).toContain('misterioso')
    expect(pedido.messages[0].content).toContain('Canal X')
  })

  it('JSON inválido: uma nova tentativa com o erro no prompt; a segunda falha termina em erro sem gravar', async () => {
    const chat = vi.fn().mockResolvedValueOnce(resposta({ tom: 1 })).mockResolvedValueOnce(resposta(DADOS_IA()))
    await criar_manipulador_gerar_formato(deps_base({ chat }))(apoio())
    expect(chat).toHaveBeenCalledTimes(2)
    const segundo = (chat.mock.calls[1][0] as PedidoChatOllama).messages.map((m) => m.content).join('\n')
    expect(segundo).toMatch(/inválid|erro/i)
    expect(segundo).toContain('tom')
    expect((chat.mock.calls[1][0] as PedidoChatOllama).model).toBe('modelo-x')

    const ruim = vi.fn(async () => resposta('não é json'))
    await expect(criar_manipulador_gerar_formato(deps_base({ chat: ruim }))(apoio())).rejects.toThrow()
    expect(ruim).toHaveBeenCalledTimes(2)
    expect(criar_formatos({ banco: tmp.banco }).listar().filter((x) => x.origem === 'referencias')).toHaveLength(1)
  })

  it('sem modelo do sistema: erro padrão e nenhum pedido ao Ollama', async () => {
    definir_config(tmp.banco, 'ollama_modelo', '')
    const deps = { ...deps_gerar_formato_padrao({ banco: tmp.banco, chat: vi.fn() }) }
    const chat = vi.fn()
    await expect(criar_manipulador_gerar_formato({ ...deps, chat })(apoio())).rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(chat).not.toHaveBeenCalled()
    definir_config(tmp.banco, 'ollama_modelo', 'modelo-y')
    expect(deps_gerar_formato_padrao({ banco: tmp.banco, chat: vi.fn() }).modelo()).toBe('modelo-y')
  })
})

describe('POST /api/formatos/gerar', () => {
  let dir = ''
  let inst: InstanciaServidor
  let base = ''
  let sem_ficha = ''
  let com_ficha = ''
  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'gangoy-formatos-gerar-'))
    inst = criar_servidor({ caminho_banco: path.join(dir, 't.sqlite'), porta: 0, manipuladores: { gerar_formato: vi.fn(async () => undefined) } })
    await inst.iniciar()
    base = `http://127.0.0.1:${inst.porta}`
    const r = criar_referencias({ banco: inst.banco })
    sem_ficha = r.criar({ tipo: 'canal', url: 'https://www.youtube.com/@a', nome: 'A' }).id
    com_ficha = r.criar({ tipo: 'canal', url: 'https://www.youtube.com/@b', nome: 'B' }).id
    const ficha_canal: FichaCanal = { padrao: ['p'], variacoes: [], licoes: ['l'], medias: { duracao_s: 300, cortes_por_minuto: 10, palavras_por_minuto: 150, lufs: null } }
    r.gravar_ficha_canal(com_ficha, ficha_canal)
  })
  afterAll(async () => {
    await inst.parar()
    rmSync(dir, { recursive: true, force: true })
  })
  const gerar = (corpo: unknown) => fetch(`${base}/api/formatos/gerar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })

  it('400 sem ids, com mais de 3, sem ficha ou inexistente', async () => {
    expect((await gerar({})).status).toBe(400)
    expect((await gerar({ referencias_ids: [] })).status).toBe(400)
    expect((await gerar({ referencias_ids: [com_ficha, com_ficha, com_ficha, com_ficha] })).status).toBe(400)
    expect((await gerar({ referencias_ids: [sem_ficha] })).status).toBe(400)
    expect((await gerar({ referencias_ids: ['nao-existe'] })).status).toBe(400)
  })

  it('202 e enfileira com referência que tem ficha de canal', async () => {
    const r = await gerar({ referencias_ids: [com_ficha] })
    expect(r.status).toBe(202)
    const { job } = (await r.json()) as { job: { id: string } }
    expect(job.id).toBeTruthy()
  })
})
