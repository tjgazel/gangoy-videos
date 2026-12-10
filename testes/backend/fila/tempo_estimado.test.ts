// kits-e-motores · 3.4 · Tempo estimado por placa (D7): média dos últimos 20 `concluido`
// com o mesmo `nome` na placa; sem histórico, a média das outras placas; sem nenhum, null
// (o mesmo valor para todas as placas).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { medias_por_placa, tempo_estimado_ms } from '../../../backend/fila/tempo_estimado'

let dir: string
let banco: ReturnType<typeof abrir_banco>

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-tempo-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'), { log: () => {} })
})

afterEach(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

let seq = 0
function job(nome: string, gpu: string, duracao_ms: number | null, status = 'concluido'): void {
  seq += 1
  const fim = 1_000_000 + seq * 100_000
  banco
    .prepare(
      'INSERT INTO jobs (id, nome, gpu, prioridade, status, criado_em, iniciado_em, finalizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(randomUUID(), nome, gpu, 'batch', status, 1, duracao_ms === null ? null : fim - duracao_ms, fim)
}

const PLACAS = ['0', '1']

describe('tempo estimado por placa', () => {
  it('Média por placa e por tipo: 4, 5 e 6 s na placa 0 → 5 s nas duas', () => {
    job('render_imagem', '0', 4000)
    job('render_imagem', '0', 5000)
    job('render_imagem', '0', 6000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '0', PLACAS)).toBe(5000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '1', PLACAS)).toBe(5000)
  })

  it('cada placa usa a sua própria média quando tem histórico', () => {
    job('render_imagem', '0', 4000)
    job('render_imagem', '1', 10_000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '0', PLACAS)).toBe(4000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '1', PLACAS)).toBe(10_000)
  })

  it('sem nenhum histórico: null em todas as placas (mesmo valor)', () => {
    expect(tempo_estimado_ms(banco, 'render_imagem', '0', PLACAS)).toBeNull()
    expect(tempo_estimado_ms(banco, 'render_imagem', '1', PLACAS)).toBeNull()
  })

  it('só os últimos 20 concluídos entram na média', () => {
    for (let i = 0; i < 5; i++) job('render_imagem', '0', 100_000)
    for (let i = 0; i < 20; i++) job('render_imagem', '0', 2000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '0', PLACAS)).toBe(2000)
  })

  it('jobs sem iniciado_em e jobs com erro são ignorados', () => {
    job('render_imagem', '0', null)
    job('render_imagem', '0', 90_000, 'erro')
    job('render_imagem', '0', 90_000, 'interrompido')
    job('render_imagem', '0', 3000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '0', PLACAS)).toBe(3000)
  })

  it('média de outro nome não interfere', () => {
    job('render_movimento', '0', 60_000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '0', PLACAS)).toBeNull()
    job('render_imagem', '1', 7000)
    expect(tempo_estimado_ms(banco, 'render_imagem', '0', PLACAS)).toBe(7000)
    expect(tempo_estimado_ms(banco, 'render_movimento', '1', PLACAS)).toBe(60_000)
  })

  it('medias_por_placa devolve a média de cada nome em cada placa, com o fallback', () => {
    job('render_imagem', '0', 4000)
    job('render_imagem', '0', 6000)
    job('render_movimento', '1', 30_000)
    expect(medias_por_placa(banco, ['render_imagem', 'render_movimento'], PLACAS)).toEqual({
      '0': { render_imagem: 5000, render_movimento: 30_000 },
      '1': { render_imagem: 5000, render_movimento: 30_000 },
    })
    expect(medias_por_placa(banco, ['outro'], PLACAS)).toEqual({ '0': { outro: null }, '1': { outro: null } })
  })
})
