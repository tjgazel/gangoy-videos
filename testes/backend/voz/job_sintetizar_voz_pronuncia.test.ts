// vozes-gratis · 3.3 · Checagem de pronúncia e novas tentativas no job `sintetizar_voz`
// (spec checagem-pronuncia — 'Checagem de pronúncia da cena', 'Checagem sem transcritor',
// 'Nova tentativa automática da voz local'). Motor, ffmpeg, síntese e transcritor são
// falsos: sem Python, sem whisper, sem rede.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_provedor_voxcpm, type DepsProvedorVoxcpm } from '../../../backend/voz/provedor_voxcpm'
import { definir_provedor_voxcpm, type PedidoSintese } from '../../../backend/voz/servico_tts'
import type { VozLocal } from '../../../backend/voz/vozes_locais'
import type { Transcritor, ResultadoPalavras } from '../../../backend/voz/transcritor'
import { criar_manipulador_sintetizar_voz, type DepsManipuladorVoz } from '../../../backend/voz/job_sintetizar_voz'
import { executar_como_job } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { listar_cenas } from '../../../backend/roteiro/enredo'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { canal_semente } from '../../apoio/canal_semente'

let raiz: string
let banco: DatabaseSync

beforeAll(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'gangoy-pronuncia-'))
  banco = abrir_banco(path.join(raiz, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  rmSync(raiz, { recursive: true, force: true })
})
afterEach(() => definir_provedor_voxcpm(null))

// 20 palavras: cada palavra trocada tira 0,05 da semelhança (1 - WER).
const PALAVRAS = 'o dragão voou sobre a aldeia e as crianças correram para ver o fogo que brilhava no céu da noite'.split(' ')
const TEXTO = PALAVRAS.join(' ')
function com_semelhanca(s: number): string {
  const erros = Math.round((1 - s) * PALAVRAS.length)
  return PALAVRAS.map((p, i) => (i < erros ? 'xyz' : p)).join(' ')
}

const DESENHADA: VozLocal = {
  id: 'abc', voz_id: 'voxcpm/abc', nome: 'Voz abc', tipo: 'desenhada', descricao: 'mulher jovem', semente: 42,
  arquivo_referencia: null, transcricao_referencia: null, genero: 'feminino', faixa_etaria: 'adulto',
  autorizacao_em: null, criada_em: 1, padrao: false, idioma: null, fonte: null, licenca: null, link_fonte: null, projeto_id: null, medidas: null,
}

// Motor falso grava "semente-<n>" no bruto; o ffmpeg falso copia para o normalizado.
function voxcpm_falso(): { deps: DepsProvedorVoxcpm; sementes: number[] } {
  const sementes: number[] = []
  const deps: DepsProvedorVoxcpm = {
    vozes: { listar: () => [DESENHADA], obter: (id) => (id === 'abc' ? DESENHADA : null) },
    motor: {
      sintetizar: async (pedido) => {
        sementes.push(pedido.semente)
        writeFileSync(pedido.saida, `semente-${pedido.semente}`)
        return { saida: pedido.saida, duracao_s: 1 }
      },
    },
    pronto: () => true,
    ffmpeg: async (args) => {
      writeFileSync(args.at(-1)!, readFileSync(args[args.indexOf('-i') + 1]))
    },
  }
  return { deps, sementes }
}

// Palavras de 0,5 s em sequência para o texto dado.
function falar(texto: string): { texto: string; palavras: { inicio: number; fim: number; texto: string }[] } {
  return { texto, palavras: texto.split(' ').map((t, i) => ({ texto: t, inicio: i * 0.5, fim: (i + 1) * 0.5 })) }
}

// Transcritor falso: lê o conteúdo do WAV e devolve o texto da semelhança mapeada.
function transcritor_por_conteudo(mapa: Record<string, number>): Transcritor & { chamadas: number } {
  const t = {
    chamadas: 0,
    transcrever: async () => ({ estado: 'ausente' as const }),
    transcrever_segmentos: async () => ({ estado: 'ausente' as const }),
    async transcrever_palavras(wav: string): Promise<ResultadoPalavras> {
      t.chamadas++
      const conteudo = readFileSync(wav, 'utf8')
      return { estado: 'ok', ...falar(com_semelhanca(mapa[conteudo] ?? 1)) }
    },
  }
  return t
}

function preparar(voz_narrador: string): { projeto_id: string; audio: string } {
  const projeto = criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: `Pronúncia ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'teste', resolucao: '720p',
    duracao_cena_s: 5, num_cenas: 1, modo_voz: 'narrado', voz_narrador,
  })
  banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`cena-${projeto.id}-1`, projeto.id, 1, 'Abertura', TEXTO, 'narrador', 'seed', Date.now())
  return { projeto_id: projeto.id, audio: path.join(pasta_cena(raiz, projeto.alias, 1), 'audio.wav') }
}

async function rodar(projeto_id: string, deps: Omit<DepsManipuladorVoz, 'banco'>) {
  const job = criar_job(banco, { nome: 'sintetizar_voz', prioridade: 'batch', projeto_id, gpu: '1', parametros: { projeto_id, ordem: 1, workspace: raiz } })
  return executar_como_job(
    { banco, relogio: relogio_real },
    { job_id: job.id, signal: new AbortController().signal },
    criar_manipulador_sintetizar_voz({ banco, agora: () => 1234, ...deps }),
  )
}

function cena(projeto_id: string) {
  return listar_cenas(banco, projeto_id)[0]
}

describe('vozes-gratis 3.3 — checagem e tentativas no job', () => {
  it('VoxCPM2 com 0,6 e depois 0,95 grava a segunda tentativa, com semente + 1000, e fica "ok"', async () => {
    const f = voxcpm_falso()
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const { projeto_id, audio } = preparar('voxcpm/abc')
    const transcritor = transcritor_por_conteudo({ 'semente-42': 0.6, 'semente-1042': 0.95 })
    const final = await rodar(projeto_id, { transcritor })
    expect(final?.status).toBe('concluido')
    expect(f.sementes).toEqual([42, 1042])
    expect(readFileSync(audio, 'utf8')).toBe('semente-1042')
    expect(readdirSync(path.dirname(audio))).toEqual(['audio.wav'])
    expect(cena(projeto_id)).toMatchObject({ pronuncia_estado: 'ok', pronuncia_em: 1234 })
    expect(cena(projeto_id).pronuncia_semelhanca).toBeCloseTo(0.95)
  })

  it('três tentativas abaixo do limite gravam a melhor e ficam "revisar"', async () => {
    const f = voxcpm_falso()
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const { projeto_id, audio } = preparar('voxcpm/abc')
    const transcritor = transcritor_por_conteudo({ 'semente-42': 0.6, 'semente-1042': 0.8, 'semente-2042': 0.7 })
    const final = await rodar(projeto_id, { transcritor })
    expect(final?.status).toBe('concluido')
    expect(f.sementes).toEqual([42, 1042, 2042])
    expect(readFileSync(audio, 'utf8')).toBe('semente-1042')
    expect(readdirSync(path.dirname(audio))).toEqual(['audio.wav'])
    const c = cena(projeto_id)
    expect(c.pronuncia_estado).toBe('revisar')
    expect(c.pronuncia_semelhanca).toBeCloseTo(0.8)
    expect(c.pronuncia_trecho).toMatchObject({ esperado: expect.stringContaining('o'), ouvido: expect.stringContaining('xyz') })
  })

  // vozes-padrao · 3.3 · A pronúncia sempre repete (só há a voz local), com a semente deslocada.
  it('síntese injetada abaixo do limite repete com semente + 1000 e fica "ok"', async () => {
    const { projeto_id, audio } = preparar('voxcpm/abc')
    const deslocamentos: (number | undefined)[] = []
    const sintetizar_voz = async (pedido: PedidoSintese) => {
      deslocamentos.push(pedido.deslocamento_semente)
      writeFileSync(pedido.saida, `falsa-${deslocamentos.length}`)
      return { ok: true }
    }
    const transcritor = transcritor_por_conteudo({ 'falsa-1': 0.5, 'falsa-2': 0.9 })
    const final = await rodar(projeto_id, { sintetizar_voz, transcritor })
    expect(final?.mensagem ?? null).toBeNull()
    expect(final?.status).toBe('concluido')
    expect(deslocamentos).toEqual([undefined, 1000])
    expect(readFileSync(audio, 'utf8')).toBe('falsa-2')
    expect(cena(projeto_id).pronuncia_estado).toBe('ok')
  })

  it('sem transcritor, a cena fica "nao_verificada" e não repete', async () => {
    const { projeto_id, audio } = preparar('voxcpm/abc')
    let n = 0
    const falsa = async (pedido: PedidoSintese) => { n++; writeFileSync(pedido.saida, 'falsa'); return { ok: true } }
    const ausente: Transcritor = { transcrever: async () => ({ estado: 'ausente' }), transcrever_segmentos: async () => ({ estado: 'ausente' }), transcrever_palavras: async () => ({ estado: 'ausente' }) }
    const final = await rodar(projeto_id, { sintetizar_voz: falsa, transcritor: ausente })
    expect(final?.status).toBe('concluido')
    expect(n).toBe(1)
    expect(readFileSync(audio, 'utf8')).toBe('falsa')
    expect(cena(projeto_id)).toMatchObject({ pronuncia_estado: 'nao_verificada', pronuncia_semelhanca: null, pronuncia_trecho: null, pronuncia_em: 1234 })
  })

  it('erro do transcritor ou transcritor não injetado também deixam "nao_verificada"', async () => {
    const falsa = async (pedido: PedidoSintese) => { writeFileSync(pedido.saida, 'falsa'); return { ok: true } }
    const com_erro = preparar('voxcpm/abc')
    const erro: Transcritor = { transcrever: async () => ({ estado: 'erro', mensagem: 'falhou' }), transcrever_segmentos: async () => ({ estado: 'ausente' }), transcrever_palavras: async () => ({ estado: 'erro', mensagem: 'falhou' }) }
    expect((await rodar(com_erro.projeto_id, { sintetizar_voz: falsa, transcritor: erro }))?.status).toBe('concluido')
    expect(cena(com_erro.projeto_id).pronuncia_estado).toBe('nao_verificada')
    const sem = preparar('voxcpm/abc')
    expect((await rodar(sem.projeto_id, { sintetizar_voz: falsa }))?.status).toBe('concluido')
    expect(cena(sem.projeto_id).pronuncia_estado).toBe('nao_verificada')
  })

  it('cancelar entre as tentativas não grava o áudio nem a pronúncia', async () => {
    const f = voxcpm_falso()
    definir_provedor_voxcpm(criar_provedor_voxcpm(f.deps))
    const { projeto_id, audio } = preparar('voxcpm/abc')
    const controle = new AbortController()
    const transcritor: Transcritor = {
      transcrever: async () => ({ estado: 'ausente' }),
      async transcrever_palavras() { controle.abort(); return { estado: 'ok', ...falar(com_semelhanca(0.5)) } },
      transcrever_segmentos: async () => ({ estado: 'ausente' }),
    }
    const job = criar_job(banco, { nome: 'sintetizar_voz', prioridade: 'batch', projeto_id, gpu: '1', parametros: { projeto_id, ordem: 1, workspace: raiz } })
    const final = await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: controle.signal },
      criar_manipulador_sintetizar_voz({ banco, transcritor }),
    )
    expect(final?.status).not.toBe('concluido')
    expect(f.sementes).toEqual([42])
    expect(readdirSync(path.dirname(audio))).toEqual([])
    expect(cena(projeto_id).pronuncia_estado).toBeNull()
  })
})
