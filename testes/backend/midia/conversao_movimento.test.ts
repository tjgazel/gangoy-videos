// movimento-real-comfyui · 4.2 · Argumentos do ffmpeg que convertem o clipe webm em mp4 (D7).
import { describe, expect, it } from 'vitest'
import { montar_args_conversao } from '../../../backend/midia/conversao_movimento'

const base = { entrada: 'in.webm', saida: 'out.mp4', duracao_s: 5, largura: 1280, altura: 720 }
const filtro = (args: string[]): string => args[args.indexOf('-vf') + 1]

describe('montar_args_conversao', () => {
  it('fator 1 não usa setpts', () => {
    const args = montar_args_conversao({ ...base, fator: 1 })
    expect(filtro(args)).not.toContain('setpts')
    expect(filtro(args)).toContain('scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720')
    expect(filtro(args)).toContain('fps=24')
  })

  it('fator 1,19 estica com setpts=1.19*PTS antes do scale', () => {
    const f = filtro(montar_args_conversao({ ...base, fator: 1.19 }))
    expect(f.startsWith('setpts=1.19*PTS,')).toBe(true)
  })

  it('1080p corta em 1920:1080', () => {
    const f = filtro(montar_args_conversao({ ...base, largura: 1920, altura: 1080, fator: 1 }))
    expect(f).toContain('crop=1920:1080')
  })

  it('codifica em h264 yuv420p, limita a duração e reporta progresso', () => {
    const args = montar_args_conversao({ ...base, fator: 1 })
    expect(args[args.indexOf('-i') + 1]).toBe('in.webm')
    expect(args[args.indexOf('-t') + 1]).toBe('5')
    expect(args[args.indexOf('-c:v') + 1]).toBe('libx264')
    expect(args[args.indexOf('-pix_fmt') + 1]).toBe('yuv420p')
    expect(args[args.indexOf('-progress') + 1]).toBe('pipe:1')
    expect(args[args.length - 1]).toBe('out.mp4')
  })
})
