// narracao-primeiro · 3.3 · O job `sintetizar_voz` grava o tempo por palavra da fala da cena
// (spec narracao-episodio — 'Tempo por palavra da fala da cena'). Síntese e transcritor falsos.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import type { PedidoSintese } from '../../../backend/voz/servico_tts'
import type { Transcritor } from '../../../backend/voz/transcritor'
import { criar_manipulador_sintetizar_voz } from '../../../backend/voz/job_sintetizar_voz'
import { executar_como_job } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { assinatura_voz } from '../../../backend/midia/assinatura_cena'
import { canal_semente } from '../../apoio/canal_semente'

let raiz: string
let banco: DatabaseSync

beforeAll(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'gangoy-palavras-'))
  banco = abrir_banco(path.join(raiz, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  rmSync(raiz, { recursive: true, force: true })
})

const TEXTO = 'Olá mundo bonito.'
const VOZ = 'voxcpm/abc'

function preparar(): string {
  const projeto = criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: `Palavras ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'teste', modelo: 'llama-3.2', estilo: null, resolucao: '720p',
    duracao_cena_s: 5, num_cenas: 1, modo_voz: 'narrado', voz_narrador: VOZ,
  })
  banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`cena-${projeto.id}-1`, projeto.id, 1, 'Abertura', TEXTO, 'narrador', 'seed', Date.now())
  return projeto.id
}

const sintetizar_voz = async (pedido: PedidoSintese) => { writeFileSync(pedido.saida, 'wav'); return { ok: true } }

function transcritor_falso(): Transcritor & { chamadas: string[] } {
  const t = {
    chamadas: [] as string[],
    transcrever: async () => ({ estado: 'ausente' as const }),
    transcrever_segmentos: async () => ({ estado: 'ausente' as const }),
    transcrever_palavras: async (_wav: string, idioma: string) => {
      t.chamadas.push(idioma)
      return {
        estado: 'ok' as const,
        texto: 'olá mundo bonito',
        palavras: [
          { texto: 'olá', inicio: 0.1, fim: 0.5 },
          { texto: 'mundo', inicio: 0.5, fim: 1 },
          { texto: 'bonito', inicio: 1, fim: 1.6 },
        ],
      }
    },
  }
  return t
}

async function rodar(projeto_id: string, transcritor?: Transcritor) {
  const job = criar_job(banco, { nome: 'sintetizar_voz', prioridade: 'batch', projeto_id, gpu: '1', parametros: { projeto_id, ordem: 1, workspace: raiz } })
  return executar_como_job(
    { banco, relogio: relogio_real },
    { job_id: job.id, signal: new AbortController().signal },
    criar_manipulador_sintetizar_voz({ banco, sintetizar_voz, ...(transcritor ? { transcritor } : {}) }),
  )
}

function ler(projeto_id: string) {
  return banco.prepare('SELECT voz_palavras, voz_palavras_assinatura, pronuncia_estado FROM cenas WHERE projeto_id = ?').get(projeto_id) as
    { voz_palavras: string | null; voz_palavras_assinatura: string | null; pronuncia_estado: string | null }
}

describe('narracao-primeiro 3.3 — palavras gravadas pelo job de voz', () => {
  it('grava 3 palavras alinhadas, com a assinatura da voz, e transcreve uma única vez', async () => {
    const projeto_id = preparar()
    const transcritor = transcritor_falso()
    const final = await rodar(projeto_id, transcritor)
    expect(final?.status).toBe('concluido')
    expect(transcritor.chamadas).toEqual(['pt'])
    const c = ler(projeto_id)
    const palavras = JSON.parse(c.voz_palavras ?? '[]') as { texto: string; inicio: number; fim: number }[]
    expect(palavras.map((p) => p.texto)).toEqual(['Olá', 'mundo', 'bonito.'])
    expect(palavras[0]).toMatchObject({ inicio: 0.1, fim: 0.5 })
    for (const p of palavras) expect(p.inicio).toBeLessThanOrEqual(p.fim)
    expect(palavras[1].inicio).toBeGreaterThanOrEqual(palavras[0].inicio)
    expect(c.voz_palavras_assinatura).toBe(assinatura_voz(TEXTO, VOZ))
    expect(c.pronuncia_estado).toBe('ok')
  })

  it('usa o idioma do canal do projeto', async () => {
    const projeto_id = preparar()
    banco.prepare("INSERT INTO canais (id, nome, nome_chave, idioma, marca, criado_em, atualizado_em) VALUES ('c-en', 'Canal EN', 'canal en', 'en', '{}', '1', '1')").run()
    banco.prepare("UPDATE projetos SET canal_id = 'c-en' WHERE id = ?").run(projeto_id)
    const transcritor = transcritor_falso()
    await rodar(projeto_id, transcritor)
    expect(transcritor.chamadas).toEqual(['en'])
  })

  it('sem transcritor: cena sem palavras, "nao_verificada" e o job não falha', async () => {
    const projeto_id = preparar()
    const final = await rodar(projeto_id)
    expect(final?.status).toBe('concluido')
    expect(ler(projeto_id)).toEqual({ voz_palavras: null, voz_palavras_assinatura: null, pronuncia_estado: 'nao_verificada' })
  })
})
