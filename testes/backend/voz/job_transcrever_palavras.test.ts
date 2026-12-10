// narracao-primeiro · 3.4 · Job `transcrever_palavras` (spec narracao-episodio — 'Transcrição das
// falas já sintetizadas'): só transcreve o audio.wav existente, sem nova síntese e sem GPU.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import type { Transcritor } from '../../../backend/voz/transcritor'
import { criar_manipulador_transcrever_palavras } from '../../../backend/voz/job_transcrever_palavras'
import { executar_como_job } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { assinatura_voz } from '../../../backend/midia/assinatura_cena'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { canal_semente } from '../../apoio/canal_semente'

let raiz: string
let banco: DatabaseSync

beforeAll(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'gangoy-transpal-'))
  banco = abrir_banco(path.join(raiz, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  rmSync(raiz, { recursive: true, force: true })
})

const TEXTO = 'Olá mundo bonito.'
const VOZ = 'voxcpm/abc'

function preparar(com_audio = true): { projeto_id: string; audio: string } {
  const projeto = criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: `Transpal ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'teste', modelo: 'llama-3.2', estilo: null, resolucao: '720p',
    duracao_cena_s: 5, num_cenas: 1, modo_voz: 'narrado', voz_narrador: VOZ,
  })
  banco
    .prepare(`INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em, assinatura_voz, voz_audio)
      VALUES (?, ?, 1, 'Abertura', ?, 'narrador', 'seed', ?, ?, ?)`)
    .run(`cena-${projeto.id}-1`, projeto.id, TEXTO, Date.now(), com_audio ? assinatura_voz(TEXTO, VOZ) : null, com_audio ? VOZ : null)
  const audio = path.join(pasta_cena(raiz, projeto.alias, 1), 'audio.wav')
  if (com_audio) { mkdirSync(path.dirname(audio), { recursive: true }); writeFileSync(audio, 'wav-original') }
  return { projeto_id: projeto.id, audio }
}

const transcritor: Transcritor = {
  transcrever: async () => ({ estado: 'ausente' }),
  transcrever_segmentos: async () => ({ estado: 'ausente' }),
  transcrever_palavras: async () => ({
    estado: 'ok', texto: 'olá mundo bonito',
    palavras: [{ texto: 'olá', inicio: 0, fim: 0.4 }, { texto: 'mundo', inicio: 0.4, fim: 1 }, { texto: 'bonito', inicio: 1, fim: 1.5 }],
  }),
}

async function rodar(projeto_id: string, t?: Transcritor) {
  const job = criar_job(banco, { nome: 'transcrever_palavras', prioridade: 'batch', projeto_id, gpu: null, parametros: { projeto_id, ordem: 1, workspace: raiz } })
  const final = await executar_como_job(
    { banco, relogio: relogio_real },
    { job_id: job.id, signal: new AbortController().signal },
    criar_manipulador_transcrever_palavras({ banco, ...(t ? { transcritor: t } : {}) }),
  )
  return { job, final }
}

function ler(projeto_id: string) {
  return banco.prepare('SELECT voz_palavras, voz_palavras_assinatura FROM cenas WHERE projeto_id = ?').get(projeto_id) as
    { voz_palavras: string | null; voz_palavras_assinatura: string | null }
}

describe('narracao-primeiro 3.4 — job transcrever_palavras', () => {
  it('grava as palavras, mantém o audio.wav intacto e não usa GPU', async () => {
    const { projeto_id, audio } = preparar()
    const { job, final } = await rodar(projeto_id, transcritor)
    expect(job.gpu).toBeNull()
    expect(final?.status).toBe('concluido')
    expect(readFileSync(audio, 'utf8')).toBe('wav-original')
    const c = ler(projeto_id)
    expect((JSON.parse(c.voz_palavras ?? '[]') as { texto: string }[]).map((p) => p.texto)).toEqual(['Olá', 'mundo', 'bonito.'])
    expect(c.voz_palavras_assinatura).toBe(assinatura_voz(TEXTO, VOZ))
  })

  it('áudio legado sem assinatura_voz: o job grava a assinatura da voz junto das palavras', async () => {
    const { projeto_id } = preparar()
    banco.prepare('UPDATE cenas SET assinatura_voz = NULL WHERE projeto_id = ?').run(projeto_id)
    const { final } = await rodar(projeto_id, transcritor)
    expect(final?.status).toBe('concluido')
    const l = banco.prepare('SELECT assinatura_voz, voz_palavras_assinatura FROM cenas WHERE projeto_id = ?').get(projeto_id) as
      { assinatura_voz: string | null; voz_palavras_assinatura: string | null }
    expect(l.assinatura_voz).toBe(assinatura_voz(TEXTO, VOZ))
    expect(l.voz_palavras_assinatura).toBe(l.assinatura_voz)
  })

  it('sem audio.wav, o job falha em pt-BR e nada é gravado', async () => {
    const { projeto_id } = preparar(false)
    const { final } = await rodar(projeto_id, transcritor)
    expect(final?.status).toBe('erro')
    expect(final?.mensagem).toMatch(/áudio/i)
    expect(ler(projeto_id).voz_palavras).toBeNull()
  })

  it('sem transcritor ou com erro dele, o job falha e a cena segue sem palavras', async () => {
    const a = preparar()
    expect((await rodar(a.projeto_id))?.final?.status).toBe('erro')
    const b = preparar()
    const com_erro: Transcritor = { ...transcritor, transcrever_palavras: async () => ({ estado: 'erro', mensagem: 'falhou' }) }
    const { final } = await rodar(b.projeto_id, com_erro)
    expect(final?.status).toBe('erro')
    expect(final?.mensagem).toContain('falhou')
    expect(ler(b.projeto_id).voz_palavras).toBeNull()
  })
})

describe('narracao-primeiro 3.4 — POST /api/voz/:id/palavras', () => {
  it('enfileira só as cenas com áudio e sem palavras (ou com assinatura diferente)', async () => {
    const { default: express } = await import('express')
    const { registrar_rotas_voz } = await import('../../../backend/voz/rotas_voz')
    const { projeto_id } = preparar() // cena 1: com áudio e sem palavras
    const alias = (banco.prepare('SELECT alias FROM projetos WHERE id = ?').get(projeto_id) as { alias: string }).alias
    const insere = (ordem: number, extra = ''): void => {
      banco.prepare(`INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em, assinatura_voz${extra ? ', voz_palavras, voz_palavras_assinatura' : ''})
        VALUES (?, ?, ?, 'x', 'Fala da cena.', 'narrador', 's', 1, 'sig'${extra ? ", '[{}]', 'sig'" : ''})`)
        .run(`c-${projeto_id}-${ordem}`, projeto_id, ordem)
      mkdirSync(pasta_cena(raiz, alias, ordem), { recursive: true })
      writeFileSync(path.join(pasta_cena(raiz, alias, ordem), 'audio.wav'), 'wav')
    }
    insere(2, 'com_palavras') // já tem palavras da assinatura atual: fora
    banco.prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, 3, ?, ?, ?, ?, 1)')
      .run(`c-${projeto_id}-3`, projeto_id, 'x', 'Sem áudio.', 'narrador', 's') // sem audio.wav: fora
    const pedidos: { nome: string; referencia?: string | null; parametros?: unknown }[] = []
    const executor = { enfileirar: (p: { nome: string; referencia?: string | null; parametros?: unknown }) => { pedidos.push(p); return { id: pedidos.length } } }
    const app = express()
    registrar_rotas_voz(app, { banco, executor: executor as never, resolver_workspace: () => raiz })
    const servidor = await new Promise<import('node:http').Server>((ok) => { const sv = app.listen(0, '127.0.0.1', () => ok(sv)) })
    try {
      const porta = (servidor.address() as { port: number }).port
      const r = await fetch(`http://127.0.0.1:${porta}/api/voz/${projeto_id}/palavras`, { method: 'POST' })
      expect(r.status).toBe(202)
      expect(pedidos.map((p) => p.nome)).toEqual(['transcrever_palavras'])
      expect(pedidos[0].parametros).toMatchObject({ projeto_id, ordem: 1, workspace: raiz })
      expect((await r.json() as { jobs: { referencia: string }[] }).jobs[0].referencia).toBe(`palavras:${projeto_id}:cena_1`)
      expect((await fetch(`http://127.0.0.1:${porta}/api/voz/nao-existe/palavras`, { method: 'POST' })).status).toBe(404)
    } finally {
      servidor.close()
    }
  })
})
