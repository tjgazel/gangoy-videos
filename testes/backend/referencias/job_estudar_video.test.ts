// estudar-referencias · 3.1 · Job `estudar_video` (spec estudo-referencias: "Estudo de um vídeo" e
// "Limpeza do vídeo estudado"; design D4-D10). Banco em tmpdir com as migrações reais; download,
// ffmpeg, transcritor e Ollama são falsos (sem rede, sem processos).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { criar_referencias, type Referencias } from '../../../backend/referencias/referencias'
import { FILTRO_CENAS, FILTRO_SOM } from '../../../backend/referencias/analise_midia'
import { definir_config } from '../../../backend/nucleo/banco'
import { modelo_do_sistema } from '../../../backend/ollama/modelo_sistema'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type { Transcritor } from '../../../backend/voz/transcritor'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import { criar_manipulador_estudar_video, deps_estudar_video_padrao, type DepsEstudarVideo } from '../../../backend/referencias/job_estudar_video'

const DURACAO = 60
let tmp: BancoTemporario
let refs: Referencias
let workspace: string
let ref_id: string

beforeEach(() => {
  tmp = banco_temporario()
  refs = criar_referencias({ banco: tmp.banco })
  workspace = mkdtempSync(path.join(os.tmpdir(), 'gangoy-estudo-'))
  const r = refs.criar({ tipo: 'video', url: 'https://www.youtube.com/watch?v=abc', nome: 'Canal X' })
  ref_id = r.id
  refs.gravar_videos(ref_id, [{ id: 'abc', titulo: 'Vídeo', duracao_s: DURACAO, views: 10, publicado_em: null }])
})
afterEach(() => {
  tmp.fechar()
  rmSync(workspace, { recursive: true, force: true })
})

// Cortes a cada 2 s → 29 cortes, 30 planos em 60 s.
const linhas_cenas = Array.from({ length: 29 }, (_, i) => `[Parsed_showinfo_1] n: ${i} pts: ${i} pts_time:${(i + 1) * 2} pos: 1`)
const linhas_som = [
  ...Array.from({ length: 600 }, (_, i) => `[Parsed_ebur128_0] t: ${((i + 1) / 10).toFixed(1)} TARGET:-23 LUFS M: -20.0 S: -21.0`),
  '[silencedetect] silence_start: 50',
  '[silencedetect] silence_end: 56 | silence_duration: 6',
  '[Parsed_ebur128_0] Summary:',
  '  Integrated loudness:',
  '    I:         -14.2 LUFS',
]

interface Opcoes { sem_audio?: boolean }
function criar_executar(op: Opcoes = {}): ExecutarFfmpeg & { chamadas: string[][] } {
  const chamadas: string[][] = []
  const fn = (async (args: string[], opcoes: { ao_stderr_linha?: (l: string) => void }) => {
    chamadas.push(args)
    if (args.includes(FILTRO_CENAS)) linhas_cenas.forEach((l) => opcoes.ao_stderr_linha?.(l))
    else if (args.includes(FILTRO_SOM)) {
      if (op.sem_audio) throw new Error('Output file does not contain any stream')
      linhas_som.forEach((l) => opcoes.ao_stderr_linha?.(l))
    } else if (args[args.length - 1].endsWith('.jpg')) writeFileSync(args[args.length - 1], 'jpg')
  }) as ExecutarFfmpeg & { chamadas: string[][] }
  fn.chamadas = chamadas
  return fn
}

const resposta = (obj: unknown) => ({ message: { content: JSON.stringify(obj) } })
const VISUAL = { estilo_visual: 'cartoon 2D', personagem_fixo: true, texto_na_tela: 'nenhum', paleta: 'azul', transicoes: 'cortes secos' }
const FICHA_LLM = {
  estrutura: 'gancho, contexto, virada, desfecho',
  gancho: { tempo_s: 0, texto: 'Pergunta inicial' },
  primeira_virada: { tempo_s: 20, texto: 'Revelação' },
  tom: 'misterioso',
  licoes: ['l1', 'l2', 'l3', 'l4', 'l5'],
  como_reproduzir: 'Use cortes a cada 2 s.',
}
// Com um modelo só, o pedido de visão se reconhece pelas imagens ou pela consolidação dos lotes.
const com_imagens = (p: PedidoChatOllama): boolean =>
  p.messages.some((m) => (m.images?.length ?? 0) > 0 || m.content.includes('Lote 1:'))
function criar_chat(ficha: unknown = FICHA_LLM) {
  return vi.fn(async (pedido: PedidoChatOllama) => (com_imagens(pedido) ? resposta(VISUAL) : resposta(ficha)))
}

const segmentos = [
  { inicio: 0, fim: 10, texto: 'um dois três quatro cinco seis sete oito nove dez' },
  { inicio: 10, fim: 30, texto: 'onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove vinte' },
]
const transcritor_ok: Pick<Transcritor, 'transcrever_segmentos'> = {
  transcrever_segmentos: vi.fn(async () => ({ estado: 'ok' as const, texto: 'x', idioma: 'pt', segmentos })),
}

function deps_base(extra: Partial<DepsEstudarVideo> = {}): DepsEstudarVideo & { executar: ReturnType<typeof criar_executar> } {
  return {
    referencias: refs,
    workspace: () => workspace,
    baixar_video: vi.fn(async (id: string, pasta: string) => {
      mkdirSync(pasta, { recursive: true })
      const arquivo = path.join(pasta, `${id}.mp4`)
      writeFileSync(arquivo, 'video')
      return arquivo
    }),
    executar: criar_executar(),
    sondar: vi.fn(async () => DURACAO),
    transcritor: transcritor_ok,
    chat: criar_chat(),
    modelo: vi.fn(() => 'modelo-x'),
    ler_arquivo: async () => Buffer.from('jpg'),
    ...extra,
  } as DepsEstudarVideo & { executar: ReturnType<typeof criar_executar> }
}

function apoio(parametros: unknown): ApoioJob {
  return { job: { id: 'j1' } as Job, parametros, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() }
}

const pasta_ref = () => path.join(workspace, 'referencias', ref_id)
const ficha = () => refs.obter(ref_id)!.videos[0].ficha

describe('job estudar_video', () => {
  it('grava a ficha com planos, cortes/min, palavras/min, LUFS, estilo visual e 5 lições', async () => {
    const deps = deps_base()
    await criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    const f = ficha()!
    expect(f.medidos.planos).toBe(30)
    expect(f.medidos.cortes_por_minuto).toBe(29)
    expect(f.medidos.palavras_por_minuto).toBe(20)
    expect(f.medidos.lufs).toBe(-14.2)
    expect(f.medidos.silencio_percentual).toBe(10)
    expect(f.medidos.trilha_percentual).not.toBeNull()
    expect(f.medidos.idioma).toBe('pt')
    expect(f.fala_medida).toBe(true)
    expect(f.descritos.estilo_visual).toBe('cartoon 2D')
    expect(f.descritos.gancho).toEqual({ tempo_s: 0, texto: 'Pergunta inicial' })
    expect(f.licoes).toHaveLength(5)
    expect(f.como_reproduzir).toBe('Use cortes a cada 2 s.')
    expect(refs.obter(ref_id)!.videos[0].estado).toBe('estudado')
    expect(refs.obter(ref_id)!.idioma).toBe('pt')
  })

  it('deixa a pasta temporária vazia e no máximo 12 quadros de 480 px', async () => {
    const deps = deps_base()
    const ao_concluir = vi.fn()
    await criar_manipulador_estudar_video({ ...deps, ao_concluir })(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    const pasta_tmp = path.join(pasta_ref(), 'tmp')
    expect(!existsSync(pasta_tmp) || readdirSync(pasta_tmp).length === 0).toBe(true)
    const quadros = readdirSync(path.join(pasta_ref(), 'quadros', 'abc'))
    expect(quadros.length).toBeGreaterThan(0)
    expect(quadros.length).toBeLessThanOrEqual(12)
    expect(ficha()!.quadros).toEqual(quadros.sort())
    const miniaturas = deps.executar.chamadas.filter((a) => a[a.length - 1].includes(path.join('quadros', 'abc')))
    expect(miniaturas.every((a) => a.includes('scale=480:-2'))).toBe(true)
    expect(ao_concluir).toHaveBeenCalledWith(ref_id, 'abc')
  })

  it('sem modelo do sistema: erro com a sugestão, nenhum pedido ao Ollama e vídeo em erro', async () => {
    definir_config(tmp.banco, 'ollama_modelo', '')
    const deps = deps_base({ modelo: () => modelo_do_sistema(tmp.banco) })
    await expect(criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc' }))).rejects.toMatchObject({
      mensagem: MSG_SEM_MODELO_IA,
      sugestao: SUGESTAO_SEM_MODELO_IA,
    })
    expect(deps.chat).not.toHaveBeenCalled()
    expect(existsSync(path.join(pasta_ref(), 'tmp', 'abc'))).toBe(false)
    const v = refs.obter(ref_id)!.videos[0]
    expect(v.ficha).toBeNull()
    expect(v.estado).toBe('erro')
    expect(v.erro).toBe(MSG_SEM_MODELO_IA)
  })

  it('visão e texto usam o mesmo modelo do sistema (as deps padrão o leem do banco)', async () => {
    const deps = deps_base()
    await criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    const modelos = (deps.chat as ReturnType<typeof vi.fn>).mock.calls.map(([p]) => (p as PedidoChatOllama).model)
    expect(modelos.length).toBeGreaterThan(1)
    expect(new Set(modelos)).toEqual(new Set(['modelo-x']))
    definir_config(tmp.banco, 'ollama_modelo', 'modelo-y')
    expect(deps_estudar_video_padrao({ banco: tmp.banco, chat: vi.fn() }).modelo()).toBe('modelo-y')
  })


  it('falha do modelo de visão depois do download apaga o vídeo', async () => {
    const chat = vi.fn(async () => {
      throw new Error('socket closed')
    })
    const deps = deps_base({ chat })
    await expect(criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc' }))).rejects.toThrow()
    expect(existsSync(path.join(pasta_ref(), 'tmp', 'abc'))).toBe(false)
    const v = refs.obter(ref_id)!.videos[0]
    expect(v.ficha).toBeNull()
    expect(v.estado).toBe('erro')
    expect(v.erro).toMatch(/visão|quadros/)
  })

  it('retomada: rodar duas vezes grava uma ficha e regrava os quadros sem acumular', async () => {
    const deps = deps_base()
    const job = criar_manipulador_estudar_video(deps)
    await job(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    writeFileSync(path.join(pasta_ref(), 'quadros', 'abc', 'velho.jpg'), 'x')
    await job(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    expect(deps.baixar_video).toHaveBeenCalledTimes(2)
    const quadros = readdirSync(path.join(pasta_ref(), 'quadros', 'abc'))
    expect(quadros).not.toContain('velho.jpg')
    expect(quadros.length).toBeLessThanOrEqual(12)
    const linhas = tmp.banco.prepare('SELECT COUNT(*) AS n FROM referencias_videos WHERE referencia_id = ?').get(ref_id) as { n: number }
    expect(linhas.n).toBe(1)
    expect(ficha()!.licoes).toHaveLength(5)
  })

  it('sem transcritor: fala não medida e ficha gravada', async () => {
    const deps = deps_base({ transcritor: null })
    await criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    const f = ficha()!
    expect(f.fala_medida).toBe(false)
    expect(f.medidos.palavras_por_minuto).toBeNull()
    expect(f.medidos.trilha_percentual).toBeNull()
    expect(f.licoes).toHaveLength(5)
  })

  it('transcritor ausente (estado ausente) também deixa a fala não medida', async () => {
    const deps = deps_base({ transcritor: { transcrever_segmentos: async () => ({ estado: 'ausente' as const }) } })
    await criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    expect(ficha()!.fala_medida).toBe(false)
  })

  it('vídeo sem áudio: som nulo e ficha gravada', async () => {
    const deps = deps_base({
      executar: criar_executar({ sem_audio: true }),
      transcritor: { transcrever_segmentos: async () => ({ estado: 'erro' as const, mensagem: 'sem áudio' }) },
    })
    await criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    const f = ficha()!
    expect(f.medidos.lufs).toBeNull()
    expect(f.medidos.silencio_percentual).toBeNull()
    expect(f.medidos.trilha_percentual).toBeNull()
    expect(f.fala_medida).toBe(false)
    expect(f.medidos.planos).toBe(30)
  })

  it('arquivo local: não chama o download e apaga o arquivo no fim', async () => {
    const deps = deps_base()
    const pasta = path.join(pasta_ref(), 'tmp', 'abc')
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'meu.mp4'), 'video')
    await criar_manipulador_estudar_video(deps)(apoio({ referencia_id: ref_id, video_id: 'abc', arquivo_local: 'meu.mp4' }))
    expect(deps.baixar_video).not.toHaveBeenCalled()
    expect(ficha()).not.toBeNull()
    expect(existsSync(pasta)).toBe(false)
  })

  it('lições fora de 5: pede de novo e depois aceita até 5', async () => {
    const chat = vi.fn(async (pedido: PedidoChatOllama) =>
      com_imagens(pedido) ? resposta(VISUAL) : resposta({ ...FICHA_LLM, licoes: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }))
    await criar_manipulador_estudar_video(deps_base({ chat }))(apoio({ referencia_id: ref_id, video_id: 'abc' }))
    const pedidos_texto = chat.mock.calls.filter(([p]) => !com_imagens(p))
    expect(pedidos_texto).toHaveLength(2)
    expect(ficha()!.licoes).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
})
