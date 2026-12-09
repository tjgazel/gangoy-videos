// estudar-referencias · 2.1 · Análise de mídia com o ffmpeg (design D5, D6, D7).
// As fixtures são trechos reais do stderr do ffmpeg (lavfi: testsrc 3 s + smptebars 3 s; áudio
// sine 2 s + silêncio 2 s + sine 2 s), copiados do binário em `ferramentas/ffmpeg`.
import { afterAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  escolher_instantes_quadros,
  escolher_miniaturas,
  extrair_quadros,
  interpretar_cenas,
  interpretar_ebur128,
  interpretar_silencio,
  medir_cenas,
  medir_som,
  percentual_trilha,
} from '../../../backend/referencias/analise_midia'
import { criar_executar_ffmpeg, type ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { ffmpeg_real } from '../../apoio/ffmpeg_real'

const CENAS = [
  "Press [q] to stop, [?] for help",
  '[Parsed_showinfo_1 @ 0000022fed481e80] config in time_base: 1/12800, frame_rate: 25/1',
  '[Parsed_showinfo_1 @ 0000022fed481e80] config out time_base: 0/0, frame_rate: 0/0',
  '[Parsed_showinfo_1 @ 0000022fed481e80] n:   0 pts:  38400 pts_time:3       duration:    512 duration_time:0.04    fmt:yuv420p cl:left sar:1/1 s:320x240 i:P iskey:1 type:I checksum:F70C9D4A plane_checksum:[6C1163CE 5F3DE910 59E8505D] mean:[96 133 127] stdev:[61.5 47.8 50.1]',
  '[Parsed_showinfo_1 @ 0000022fed481e80] color_range:tv color_space:bt470bg color_primaries:unknown color_trc:unknown',
]

const EBUR = [
  '[Parsed_ebur128_0 @ 00000244befd97c0] t: 0.0999773  TARGET:-23 LUFS    M:-120.7 S:-120.7     I: -70.0 LUFS       LRA:   0.0 LU',
  '[Parsed_ebur128_0 @ 00000244befd97c0] t: 0.399977   TARGET:-23 LUFS    M: -21.8 S:-120.7     I: -21.8 LUFS       LRA:   0.0 LU',
  '[Parsed_ebur128_0 @ 00000244befd97c0] t: 2.399977   TARGET:-23 LUFS    M: -58.9 S:-120.7     I: -22.1 LUFS       LRA:   0.0 LU',
  '[Parsed_ebur128_0 @ 00000244befd97c0] t: 2.499977   TARGET:-23 LUFS    M:-158.5 S:-120.7     I: -22.1 LUFS       LRA:   0.0 LU',
  '[Parsed_silencedetect_1 @ 00000244befd9bc0] silence_start: 1.999955',
  '[Parsed_ebur128_0 @ 00000244befd97c0] t: 4.099977   TARGET:-23 LUFS    M: -27.8 S: -26.5     I: -22.3 LUFS       LRA:   2.8 LU',
  '[Parsed_silencedetect_1 @ 00000244befd9bc0] silence_end: 4.000068 | silence_duration: 2.000113',
  '[Parsed_ebur128_0 @ 00000244befd97c0] Summary:',
  '',
  '  Integrated loudness:',
  '    I:         -22.1 LUFS',
  '    Threshold: -32.2 LUFS',
  '',
  '  Loudness range:',
  '    LRA:         2.8 LU',
]

describe('interpretar_cenas', () => {
  it('um_corte_em_3s_vira_dois_planos', () => {
    const r = interpretar_cenas(CENAS, 6)
    expect(r.planos).toEqual([
      { inicio_s: 0, fim_s: 3 },
      { inicio_s: 3, fim_s: 6 },
    ])
    expect(r.duracao_media_plano_s).toBe(3)
    expect(r.cortes_por_minuto).toBe(10)
  })

  it('sem_cortes_um_plano_so', () => {
    const r = interpretar_cenas(['Press [q] to stop'], 10)
    expect(r.planos).toEqual([{ inicio_s: 0, fim_s: 10 }])
    expect(r.cortes_por_minuto).toBe(0)
  })
})

describe('interpretar_ebur128', () => {
  it('lufs_do_resumo_e_serie_momentanea', () => {
    const r = interpretar_ebur128(EBUR)
    expect(r.lufs).toBe(-22.1)
    expect(r.serie).toHaveLength(5)
    expect(r.serie[0]).toEqual({ t: 0.0999773, m: -120.7 })
    expect(r.serie[4]).toEqual({ t: 4.099977, m: -27.8 })
  })

  it('sem_resumo_lufs_null', () => {
    expect(interpretar_ebur128(EBUR.slice(0, 3)).lufs).toBeNull()
  })
})

describe('interpretar_silencio', () => {
  it('intervalo_e_percentual', () => {
    const r = interpretar_silencio(EBUR, 6)
    expect(r.intervalos).toEqual([{ inicio_s: 1.999955, fim_s: 4.000068 }])
    expect(r.silencio_percentual).toBe(33.3)
  })

  it('silencio_sem_fim_vai_ate_a_duracao', () => {
    const r = interpretar_silencio(['[Parsed_silencedetect_1 @ 0] silence_start: 8'], 10)
    expect(r.intervalos).toEqual([{ inicio_s: 8, fim_s: 10 }])
    expect(r.silencio_percentual).toBe(20)
  })
})

describe('percentual_trilha', () => {
  const serie = [
    { t: 1, m: -20 }, // fala
    { t: 2, m: -30 }, // fora da fala, acima de -45
    { t: 3, m: -60 }, // fora da fala, abaixo
    { t: 4, m: -40 }, // fora da fala, acima
    { t: 5, m: -70 }, // fora da fala, abaixo
  ]
  it('percentual_fora_da_fala', () => {
    expect(percentual_trilha(serie, [{ inicio_s: 0, fim_s: 1.5 }], 5)).toBe(50)
  })
  it('sem_fala_medida_null', () => {
    expect(percentual_trilha(serie, [], 5)).toBeNull()
  })
})

describe('escolha de quadros', () => {
  it('meio_de_cada_plano', () => {
    expect(
      escolher_instantes_quadros([
        { inicio_s: 0, fim_s: 3 },
        { inicio_s: 3, fim_s: 6 },
      ]),
    ).toEqual([1.5, 4.5])
  })
  it('acima_de_40_amostra_40_por_igual', () => {
    const planos = Array.from({ length: 100 }, (_, i) => ({ inicio_s: i, fim_s: i + 1 }))
    const r = escolher_instantes_quadros(planos)
    expect(r).toHaveLength(40)
    expect(r[0]).toBe(0.5)
    expect(r[39]).toBe(99.5)
  })
  it('miniaturas_ate_12', () => {
    const instantes = Array.from({ length: 30 }, (_, i) => i)
    const r = escolher_miniaturas(instantes)
    expect(r).toHaveLength(12)
    expect(r[0]).toBe(0)
    expect(r[11]).toBe(29)
    expect(escolher_miniaturas([1, 2])).toEqual([1, 2])
  })
})

// ExecutarFfmpeg falso: guarda os args e devolve as linhas pelo `ao_stderr_linha`.
function fake(linhas: string[]): { executar: ExecutarFfmpeg; chamadas: string[][] } {
  const chamadas: string[][] = []
  const executar: ExecutarFfmpeg = async (args, opcoes) => {
    chamadas.push(args)
    for (const linha of linhas) opcoes.ao_stderr_linha?.(linha)
  }
  return { executar, chamadas }
}

describe('execução com ffmpeg injetado', () => {
  it('medir_cenas_usa_select_showinfo', async () => {
    const { executar, chamadas } = fake(CENAS)
    const r = await medir_cenas(executar, 'v.mp4', 6)
    expect(r.planos).toHaveLength(2)
    expect(chamadas[0]).toContain("select='gt(scene,0.3)',showinfo")
    expect(chamadas[0].slice(-3)).toEqual(['-f', 'null', '-'])
  })

  it('medir_som_uma_passada_ebur128_e_silencedetect', async () => {
    const { executar, chamadas } = fake(EBUR)
    const r = await medir_som(executar, 'v.mp4', 6)
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0]).toContain('ebur128=peak=none,silencedetect=noise=-35dB:d=0.5')
    expect(r.lufs).toBe(-22.1)
    expect(r.silencio_percentual).toBe(33.3)
    expect(r.serie).toHaveLength(5)
  })

  it('extrair_quadros_um_por_instante_com_escala', async () => {
    const { executar, chamadas } = fake([])
    const pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-quadros-'))
    try {
      const arquivos = await extrair_quadros(executar, 'v.mp4', [1.5, 4.5], pasta, 480)
      expect(arquivos).toEqual([path.join(pasta, 'quadro_001.jpg'), path.join(pasta, 'quadro_002.jpg')])
      expect(chamadas).toHaveLength(2)
      const args = chamadas[1]
      expect(args.slice(args.indexOf('-ss'), args.indexOf('-ss') + 4)).toEqual(['-ss', '4.5', '-i', 'v.mp4'])
      expect(args).toContain('scale=480:-2')
      expect(args.at(-1)).toBe(arquivos[1])
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })
})

const binario = ffmpeg_real()
let pasta_real: string | null = null
afterAll(() => {
  if (pasta_real) rmSync(pasta_real, { recursive: true, force: true })
})

describe.skipIf(!binario)('análise com ffmpeg real', () => {
  it('cenas_som_e_quadros_de_video_lavfi', async () => {
    pasta_real = mkdtempSync(path.join(tmpdir(), 'gangoy-analise-'))
    const video = path.join(pasta_real, 'teste.mp4')
    execFileSync(
      binario!,
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'lavfi', '-i', 'testsrc=duration=3:size=320x240:rate=25',
        '-f', 'lavfi', '-i', 'smptebars=duration=3:size=320x240:rate=25',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
        '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=2',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
        '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[v];[2:a][3:a][4:a]concat=n=3:v=0:a=1[a]',
        '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', video,
      ],
      { windowsHide: true },
    )
    const executar = criar_executar_ffmpeg(binario!)
    const cenas = await medir_cenas(executar, video, 6)
    expect(cenas.planos).toHaveLength(2)
    expect(cenas.planos[0].fim_s).toBeCloseTo(3, 1)
    const som = await medir_som(executar, video, 6)
    expect(som.lufs).not.toBeNull()
    expect(som.silencio_percentual).toBeGreaterThan(25)
    expect(som.silencio_percentual).toBeLessThan(45)
    const quadros = await extrair_quadros(executar, video, escolher_instantes_quadros(cenas.planos), path.join(pasta_real, 'q'), 480)
    expect(quadros).toHaveLength(2)
    for (const q of quadros) expect(existsSync(q)).toBe(true)
  }, 60_000)
})
