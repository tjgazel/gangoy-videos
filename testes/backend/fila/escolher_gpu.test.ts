// executor-jobs · 2.2a · Escolha da GPU (D-7), chave do recurso e prioridade (D-6).
import { describe, expect, it } from 'vitest'
import { chave_recurso, comparar_prioridade, escolher_gpu } from '../../../backend/fila/agendador_gpu'
import type { Gpu } from '../../../backend/sistema/perfil_recursos'

const gpu = (vram_livre_gb: number): Gpu => ({ nome: 'NVIDIA', vram_total_gb: 24, vram_livre_gb })

describe('escolher_gpu', () => {
  it('sem GPUs, render_imagem → null', () => {
    expect(escolher_gpu('render_imagem', [])).toBeNull()
  })

  // kits-e-motores · 3.5 (D7): render vai para o grupo do ComfyUI (a placa é gravada ao começar).
  it('com 1 GPU, render → grupo "comfyui" e voz → "0"', () => {
    const gpus = [gpu(10)]
    expect(escolher_gpu('render_imagem', gpus)).toBe('comfyui')
    // video-ken-burns: o vídeo é ffmpeg na CPU → fila compartilhada, sem ocupar a GPU do ComfyUI
    expect(escolher_gpu('render_video', gpus)).toBeNull()
    expect(escolher_gpu('sintetizar_voz', gpus)).toBe('0')
  })

  it('com 2 GPUs, voz → "1" e render_imagem → "comfyui"', () => {
    const gpus = [gpu(20), gpu(4)]
    expect(escolher_gpu('sintetizar_voz', gpus)).toBe('1')
    expect(escolher_gpu('render_imagem', gpus)).toBe('comfyui')
  })

  it('com 3 GPUs, voz → a de maior VRAM livre entre "1" e "2"', () => {
    expect(escolher_gpu('sintetizar_voz', [gpu(30), gpu(4), gpu(8)])).toBe('2')
    // vozes-das-referencias · 4.3 · a voz do narrador usa a mesma placa da voz
    expect(escolher_gpu('criar_voz_narrador', [gpu(30), gpu(4), gpu(8)])).toBe('2')
    expect(escolher_gpu('sintetizar_voz', [gpu(30), gpu(9), gpu(8)])).toBe('1')
  })

  it('gerar_enredo e exportar → null em qualquer perfil', () => {
    for (const gpus of [[], [gpu(10)], [gpu(10), gpu(5)], [gpu(1), gpu(2), gpu(3)]]) {
      expect(escolher_gpu('gerar_enredo', gpus)).toBeNull()
      expect(escolher_gpu('exportar', gpus)).toBeNull()
    }
  })
})

describe('chave_recurso', () => {
  it("null → 'compartilhada'; '1' → '1'", () => {
    expect(chave_recurso(null)).toBe('compartilhada')
    expect(chave_recurso('1')).toBe('1')
  })
})

describe('comparar_prioridade', () => {
  it('interativo antes de batch; mesma prioridade → 0', () => {
    expect(comparar_prioridade('interativo', 'batch')).toBeLessThan(0)
    expect(comparar_prioridade('batch', 'interativo')).toBeGreaterThan(0)
    expect(comparar_prioridade('batch', 'batch')).toBe(0)
    expect(comparar_prioridade('interativo', 'interativo')).toBe(0)
  })
})
