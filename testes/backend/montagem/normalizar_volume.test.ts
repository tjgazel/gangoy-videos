// narracao-primeiro 6.2 · Normalização de volume (loudnorm em duas passagens) com ffmpeg fake.
import { describe, expect, it } from 'vitest'
import { normalizar_volume } from '../../../backend/montagem/normalizar_volume'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'

function bloco_json(valores: Record<string, string>): string[] {
  return ['[Parsed_loudnorm_0 @ 000001] ', ...JSON.stringify(valores, null, 4).split('\n')]
}

const MEDIDO = {
  input_i: '-30.12', input_tp: '-14.50', input_lra: '3.20', input_thresh: '-40.80', target_offset: '0.55',
}

function fake(chamadas: string[][], respostas: Array<Record<string, string>>): ExecutarFfmpeg {
  let i = 0
  return async (args, opcoes) => {
    chamadas.push(args)
    for (const linha of bloco_json(respostas[i++] ?? {})) opcoes.ao_stderr_linha?.(linha)
  }
}

describe('normalizar_volume (ffmpeg fake)', () => {
  it('mede na 1ª passagem e aplica na 2ª com loudnorm=I=-14:TP=-1, valores medidos e -c:v copy', async () => {
    const chamadas: string[][] = []
    const executar = fake(chamadas, [MEDIDO, { ...MEDIDO, output_i: '-14.10' }])
    const r = await normalizar_volume(executar, 'in.mp4', 'out.mp4')

    expect(chamadas).toHaveLength(2)
    const filtro1 = chamadas[0][chamadas[0].indexOf('-af') + 1]
    expect(filtro1).toContain('loudnorm=I=-14:TP=-1')
    expect(filtro1).toContain('print_format=json')
    expect(chamadas[0]).toContain('null')

    const filtro2 = chamadas[1][chamadas[1].indexOf('-af') + 1]
    expect(filtro2).toContain('loudnorm=I=-14:TP=-1')
    expect(filtro2).toContain('measured_I=-30.12')
    expect(filtro2).toContain('measured_TP=-14.50')
    expect(filtro2).toContain('measured_LRA=3.20')
    expect(filtro2).toContain('measured_thresh=-40.80')
    expect(filtro2).toContain('offset=0.55')
    expect(chamadas[1].join(' ')).toContain('-c:v copy')
    expect(chamadas[1][chamadas[1].length - 1]).toBe('out.mp4')
    expect(r.lufs).toBeCloseTo(-14.1, 5)
  })

  it('áudio sem sinal (input_i = -inf): pula o loudnorm, copia o arquivo e devolve lufs null', async () => {
    const chamadas: string[][] = []
    const executar = fake(chamadas, [{ ...MEDIDO, input_i: '-inf' }])
    const r = await normalizar_volume(executar, 'in.mp4', 'out.mp4')
    expect(r.lufs).toBeNull()
    expect(chamadas).toHaveLength(2)
    expect(chamadas[1].join(' ')).not.toContain('loudnorm')
    expect(chamadas[1]).toEqual(expect.arrayContaining(['-c', 'copy']))
    expect(chamadas[1][chamadas[1].length - 1]).toBe('out.mp4')
  })

  it('saída sem o JSON do loudnorm → erro em pt-BR', async () => {
    const executar: ExecutarFfmpeg = async () => {}
    await expect(normalizar_volume(executar, 'in.mp4', 'out.mp4')).rejects.toThrow(/loudnorm/)
  })
})
