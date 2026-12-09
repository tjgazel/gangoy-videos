// video-ken-burns · 2.1 · Argumentos do ffmpeg para o movimento Ken Burns (design D-1).
import { describe, expect, it } from 'vitest'
import { escolher_movimento, montar_args_ken_burns } from '../../../backend/midia/ken_burns'

const base = { imagem: 'cena.png', saida: 'video.parcial.mp4', duracao_s: 5, fps: 24, largura: 1280, altura: 720 }

function filtro_de(args: string[]): string {
  return args[args.indexOf('-vf') + 1]
}

describe('ken_burns · montar_args_ken_burns', () => {
  it('mesmo_seed_mesmos_args: duas chamadas com o mesmo seed dão argumentos idênticos', () => {
    const a = montar_args_ken_burns({ ...base, seed: 'a1b2c3d4' })
    const b = montar_args_ken_burns({ ...base, seed: 'a1b2c3d4' })
    expect(a).toEqual(b)
  })

  it('quatro_movimentos: 20 seeds cobrem os 4 movimentos', () => {
    const movimentos = new Set<string>()
    const filtros = new Set<string>()
    for (let i = 0; i < 20; i++) {
      const seed = `seed-${i}-${(i * 7919).toString(16)}`
      movimentos.add(escolher_movimento(seed))
      filtros.add(filtro_de(montar_args_ken_burns({ ...base, seed })))
    }
    expect([...movimentos].sort()).toEqual(['pan_direita', 'pan_esquerda', 'zoom_in', 'zoom_out'])
    expect(filtros.size).toBe(4)
  })

  it('args_obrigatorios: filtro, codec, taxa, frames e progresso', () => {
    const args = montar_args_ken_burns({ ...base, seed: 'abc' })
    const filtro = filtro_de(args)
    expect(filtro).toContain('zoompan')
    expect(filtro).toContain('scale=5120:2880')
    expect(filtro).toContain('flags=lanczos')
    expect(filtro).toContain('crop=5120:2880')
    expect(filtro).toContain('s=1280x720')
    expect(filtro.indexOf('scale=5120:2880')).toBeGreaterThanOrEqual(0)
    expect(filtro.indexOf('scale=5120:2880')).toBeLessThan(filtro.indexOf('zoompan'))
    expect(args).toContain('libx264')
    expect(args[args.indexOf('-pix_fmt') + 1]).toBe('yuv420p')
    expect(args[args.indexOf('-r') + 1]).toBe('24')
    expect(args[args.indexOf('-frames:v') + 1]).toBe('120')
    expect(args[args.indexOf('-progress') + 1]).toBe('pipe:1')
    expect(args[args.indexOf('-i') + 1]).toBe('cena.png')
    expect(args[args.length - 1]).toBe('video.parcial.mp4')
  })

  it('1080p usa escala 3840:2160 e o número de frames segue a duração', () => {
    const args = montar_args_ken_burns({ ...base, largura: 1920, altura: 1080, duracao_s: 3.5, seed: 'x' })
    expect(filtro_de(args)).toContain('scale=7680:4320')
    expect(filtro_de(args)).toContain('s=1920x1080')
    expect(args[args.indexOf('-frames:v') + 1]).toBe('84')
  })
})
