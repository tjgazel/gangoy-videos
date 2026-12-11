// vozes-automaticas · 3.4 · D4: o job `criar_voz_personagem` vai para a mesma placa da síntese de voz.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_executor } from '../../../backend/fila/executor_jobs'
import { escolher_gpu } from '../../../backend/fila/agendador_gpu'
import { relogio_real } from '../../../backend/nucleo/relogio'

let dir: string
let banco: ReturnType<typeof abrir_banco>

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-vozauto-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'), { log: () => {} })
})

afterEach(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const DUAS = [
  { nome: 'NVIDIA', vram_total_gb: 24, vram_livre_gb: 20 },
  { nome: 'NVIDIA', vram_total_gb: 16, vram_livre_gb: 14 },
]

describe('criar_voz_personagem na placa da voz', () => {
  it('escolher_gpu trata como sintetizar_voz, com e sem placa fixa', () => {
    expect(escolher_gpu('criar_voz_personagem', DUAS)).toBe(escolher_gpu('sintetizar_voz', DUAS))
    expect(escolher_gpu('criar_voz_personagem', DUAS, '0')).toBe('0')
    expect(escolher_gpu('criar_voz_personagem', [])).toBeNull()
  })

  it('Mesma placa da síntese: com a voz na placa 1, o job é gravado na 1', () => {
    const ex = criar_executor({ banco, relogio: relogio_real, gpus: DUAS, gpu_voz: '1', manipuladores: {} })
    const voz = ex.enfileirar({ nome: 'sintetizar_voz' })
    const auto = ex.enfileirar({ nome: 'criar_voz_personagem', prioridade: 'batch', referencia: 'voz_auto:p1' })
    expect(voz.gpu).toBe('1')
    expect(auto.gpu).toBe('1')
  })
})
