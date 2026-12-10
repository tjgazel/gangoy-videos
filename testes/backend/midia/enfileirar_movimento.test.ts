// movimento-real-comfyui · 4.5 · `enfileirar_video_cena` escolhe `render_movimento` no modo `movimento`
// (prompt da cena + sufixo de D12) e mantém `render_video` no Ken Burns. Executor fake, sem ComfyUI.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { criar_projeto, obter_projeto } from '../../../backend/projetos/projetos'
import { enfileirar_video_cena } from '../../../backend/midia/enfileirar_video'
import { NEGATIVO_MOVIMENTO } from '../../../backend/comfyui/workflow_movimento'
import { definir_config } from '../../../backend/nucleo/banco'
import { prompt_da_cena } from '../../../backend/midia/prompt_cena'
import type { ExecutorJobs, PedidoJob } from '../../../backend/fila/executor_jobs'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { canal_semente } from '../../apoio/canal_semente'

let tmp: BancoTemporario
let banco: DatabaseSync
let pedidos: PedidoJob[]
const executor = {
  enfileirar: (p: PedidoJob) => {
    pedidos.push(p)
    return { id: `job-${pedidos.length}` }
  },
} as unknown as ExecutorJobs

function projeto_com(extra: Record<string, unknown>) {
  const id = criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: 'Projeto movimento',
    descricao: 'd',
    modelo: 'm',
    estilo: null,
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 3,
    modo_voz: 'narrado',
    voz_narrador: 'pf_dora',
    ...extra,
  }).id
  banco
    .prepare('INSERT INTO cenas (projeto_id, ordem, descricao, duracao_s, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, 2, 'Ana corre na praia', 4, 'abcdef0123456789', Date.now())
  return obter_projeto(banco, id)!
}

beforeEach(() => {
  tmp = banco_temporario()
  banco = tmp.banco
  pedidos = []
})
afterEach(() => tmp.fechar())

describe('enfileirar_video_cena · modo movimento', () => {
  it('enfileira render_movimento com modelo, prompt, negativo e fallback', () => {
    const p = projeto_com({ modo_video: 'movimento', modelo_movimento: 'wan', fallback_ken_burns: false })
    const r = enfileirar_video_cena(banco, executor, p, 2, 'interativo', '/ws')
    expect(r.referencia).toBe(`video:${p.id}:cena_2`)
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0].nome).toBe('render_movimento')
    expect(pedidos[0].referencia).toBe(`video:${p.id}:cena_2`)
    const par = pedidos[0].parametros as Record<string, unknown>
    const base = prompt_da_cena(banco, p, 2)
    expect(par.modelo).toBe('wan')
    expect(par.prompt).toBe(`${base.positivo}, subtle natural motion, gentle camera movement`)
    expect(par.negativo).toBe(NEGATIVO_MOVIMENTO)
    expect(par.resolucao_ltx).toBe('960x544')
    expect(par.fallback_ken_burns).toBe(false)
    expect(par).toMatchObject({ alias: p.alias, ordem: 2, workspace: '/ws', duracao_cena_s: 4, resolucao: '720p' })
    expect(typeof par.seed).toBe('string')
  })

  it('a config movimento_ltx_resolucao chega aos parâmetros; valor inválido cai no padrão', () => {
    const p = projeto_com({ modo_video: 'movimento', modelo_movimento: 'ltx' })
    definir_config(banco, 'movimento_ltx_resolucao', '1216x704')
    enfileirar_video_cena(banco, executor, p, 2, 'interativo', '/ws')
    definir_config(banco, 'movimento_ltx_resolucao', '999x1')
    enfileirar_video_cena(banco, executor, p, 2, 'interativo', '/ws')
    expect((pedidos[0].parametros as Record<string, unknown>).resolucao_ltx).toBe('1216x704')
    expect((pedidos[1].parametros as Record<string, unknown>).resolucao_ltx).toBe('960x544')
  })

  it('com prompt_movimento da cena, o positivo começa por ele e dispensa o sufixo genérico', () => {
    const p = projeto_com({ modo_video: 'movimento', modelo_movimento: 'ltx' })
    const texto = 'the girl turns her head, slow camera push-in'
    banco.prepare('UPDATE cenas SET prompt_movimento = ? WHERE projeto_id = ? AND ordem = ?').run(`  ${texto} `, p.id, 2)
    enfileirar_video_cena(banco, executor, p, 2, 'interativo', '/ws')
    const par = pedidos[0].parametros as Record<string, string>
    expect(par.prompt.startsWith(`${texto}, `)).toBe(true)
    expect(par.prompt).toBe(`${texto}, ${prompt_da_cena(banco, p, 2).positivo}`)
    expect(par.prompt).not.toContain('subtle natural motion')
  })

  it('sem prompt_movimento (null ou vazio) mantém o sufixo genérico', () => {
    const p = projeto_com({ modo_video: 'movimento', modelo_movimento: 'ltx' })
    enfileirar_video_cena(banco, executor, p, 2, 'interativo', '/ws')
    banco.prepare('UPDATE cenas SET prompt_movimento = ? WHERE projeto_id = ? AND ordem = ?').run('   ', p.id, 2)
    enfileirar_video_cena(banco, executor, p, 2, 'interativo', '/ws')
    for (const ped of pedidos) expect((ped.parametros as Record<string, string>).prompt).toContain('subtle natural motion')
  })

  it('em ken_burns segue com render_video', () => {
    const p = projeto_com({ modo_video: 'ken_burns' })
    enfileirar_video_cena(banco, executor, p, 2, 'batch', '/ws')
    expect(pedidos[0].nome).toBe('render_video')
    expect((pedidos[0].parametros as Record<string, unknown>).modelo).toBeUndefined()
  })
})
