// vozes-automaticas · 3.5 · D5: disparo derivado do banco (spec "Disparo da voz automática").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { criar_job, listar_jobs } from '../../../backend/fila/fila_jobs'
import type { ExecutorJobs, PedidoJob } from '../../../backend/fila/executor_jobs'
import { enfileirar_vozes_automaticas } from '../../../backend/voz/disparo_voz_automatica'

let tmp: BancoTemporario
beforeEach(() => { tmp = banco_temporario() })
afterEach(() => tmp.fechar())

const pedidos: PedidoJob[] = []
// Executor mínimo: grava o job pendente de verdade (a idempotência lê a tabela `jobs`).
const executor = { enfileirar: (p: PedidoJob) => { pedidos.push(p); return criar_job(tmp.banco, p) } } as unknown as ExecutorJobs
beforeEach(() => { pedidos.length = 0 })

let relogio = 1_000
// `criar_personagem` recusa voz repetida: a voz entra direto, com `criado_em` crescente.
function ficha(projeto: string, nome: string, genero: 'feminino' | 'masculino' | null, voz: string | null, tipo: 'personagem' | 'objeto' | 'cenario' = 'personagem'): string {
  const c = criar_personagem(tmp.banco, projeto, { nome, descricao_visual: nome, genero, faixa_etaria: genero ? 'adulto' : null, voz: null, tipo })
  tmp.banco.prepare('UPDATE personagens SET voz = ?, criado_em = ? WHERE id = ?').run(voz, relogio++, c.id)
  return c.id
}
const V = 'voxcpm/padrao-adulto_m1'
const pronto = () => true
const rodar = (p: string, prontidao: () => boolean | Promise<boolean> = pronto) => enfileirar_vozes_automaticas(tmp.banco, executor, p, '/ws', prontidao)

describe('enfileirar_vozes_automaticas', () => {
  it('quinto personagem repetido: só ele ganha job batch, com os parâmetros do job', async () => {
    const p = projeto_de_teste(tmp.banco, 1)
    const ids = [1, 2, 3, 4].map((n) => ficha(p, `H${n}`, 'masculino', `voxcpm/padrao-adulto_m${n}`))
    const quinto = ficha(p, 'H5', 'masculino', 'voxcpm/padrao-adulto_m1')
    const jobs = await rodar(p)
    expect(jobs).toHaveLength(1)
    expect(pedidos[0]).toMatchObject({
      nome: 'criar_voz_personagem', prioridade: 'batch', projeto_id: p, referencia: `voz_auto:${quinto}`,
      parametros: { projeto_id: p, personagem_id: quinto, voz_anterior: 'voxcpm/padrao-adulto_m1', origem: 'automatico', workspace: '/ws' },
    })
    expect(ids).toHaveLength(4)
  })

  it('o id sem prefixo conta como a mesma voz', async () => {
    const p = projeto_de_teste(tmp.banco, 1)
    ficha(p, 'A', 'masculino', V)
    const b = ficha(p, 'B', 'masculino', 'padrao-adulto_m1')
    await rodar(p)
    expect(pedidos.map((x) => x.referencia)).toEqual([`voz_auto:${b}`])
  })

  it('personagem sem voz também ganha job', async () => {
    const p = projeto_de_teste(tmp.banco, 1)
    const a = ficha(p, 'A', 'feminino', null)
    await rodar(p)
    expect(pedidos.map((x) => x.referencia)).toEqual([`voz_auto:${a}`])
  })

  it('disparo idempotente: a segunda chamada não cria outro job', async () => {
    const p = projeto_de_teste(tmp.banco, 1)
    ficha(p, 'A', 'masculino', V)
    ficha(p, 'B', 'masculino', V)
    await rodar(p)
    expect(await rodar(p)).toHaveLength(0)
    expect(listar_jobs(tmp.banco).filter((j) => j.nome === 'criar_voz_personagem')).toHaveLength(1)
  })

  it('tentativa anterior e fala sintetizada: nenhum dos dois ganha job', async () => {
    const p = projeto_de_teste(tmp.banco, 1)
    ficha(p, 'A', 'masculino', V)
    const b = ficha(p, 'B', 'masculino', V)
    const c = ficha(p, 'C', 'masculino', V)
    tmp.banco.prepare('UPDATE personagens SET voz_tentada_em = 5 WHERE id = ?').run(b)
    tmp.banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, falante, voz_audio) VALUES ('c1', ?, 1, 'd', 's', 1, 'C', 'a.wav')")
      .run(p)
    expect(await rodar(p)).toHaveLength(0)
    expect(c).toBeTruthy()
  })

  it('VoxCPM2 ausente: nenhum job e ninguém marcado como tentado', async () => {
    const p = projeto_de_teste(tmp.banco, 1)
    ficha(p, 'A', 'masculino', V)
    ficha(p, 'B', 'masculino', V)
    expect(await rodar(p, async () => false)).toHaveLength(0)
    expect(pedidos).toHaveLength(0)
    expect(tmp.banco.prepare('SELECT count(*) AS n FROM personagens WHERE voz_tentada_em IS NOT NULL').get()).toEqual({ n: 0 })
  })

  it('sem gênero, objeto e cenário são ignorados', async () => {
    const p = projeto_de_teste(tmp.banco, 1)
    ficha(p, 'Sem', null, null)
    ficha(p, 'Obj', 'masculino', null, 'objeto')
    ficha(p, 'Cen', 'masculino', null, 'cenario')
    expect(await rodar(p)).toHaveLength(0)
  })
})
