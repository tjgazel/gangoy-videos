// episodio-editavel · 3.2 · Legenda (.srt/.vtt) embutida no final e áudio .m4a ao lado do mp4.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_exportar, type FuncaoFfmpeg } from '../../../backend/montagem/job_exportar'
import { rodar_job } from '../../apoio/rodar_job'

let dir_app: string
let workspace: string
let banco: DatabaseSync
let chamadas: string[][]
let falhar_concat = false

const pasta_projeto = () => path.join(workspace, 'projetos', 'meu-video')

// WAV mínimo: só o cabeçalho RIFF (16 kHz, mono, 16 bits), com o tamanho do `data` declarado.
function wav_de(segundos: number): Buffer {
  const byte_rate = 32000
  const dados = Math.round(segundos * byte_rate)
  const b = Buffer.alloc(44)
  b.write('RIFF', 0, 'ascii')
  b.writeUInt32LE(36 + dados, 4)
  b.write('WAVE', 8, 'ascii')
  b.write('fmt ', 12, 'ascii')
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(16000, 24)
  b.writeUInt32LE(byte_rate, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36, 'ascii')
  b.writeUInt32LE(dados, 40)
  return b
}

function preparar_cena(ordem: number, audio_s?: number): void {
  const pasta = path.join(pasta_projeto(), `cena_${ordem}`)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, 'video.mp4'), Buffer.from(`FAKE_${ordem}`))
  if (audio_s !== undefined) writeFileSync(path.join(pasta, 'audio.wav'), wav_de(audio_s))
}

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-leg-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-leg-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

beforeEach(() => {
  rmSync(pasta_projeto(), { recursive: true, force: true })
  chamadas = []
  falhar_concat = false
})

// Cria o arquivo de saída (último argumento), como o ffmpeg real.
const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
  chamadas.push(args)
  if (falhar_concat && args.includes('concat')) throw new Error('ffmpeg falhou')
  writeFileSync(args[args.length - 1], Buffer.from('MP4'))
}

function exportar(parametros: Record<string, unknown>) {
  return rodar_job(banco, 'exportar', criar_manipulador_exportar({ ffmpeg: ffmpeg_fake, sondar: async () => 4 }), {
    alias: 'meu-video',
    workspace,
    ...parametros,
  })
}

const cenas_com_fala = [
  { ordem: 1, texto_fala: '', descricao: '' },
  { ordem: 2, texto_fala: 'Olá mundo', descricao: 'd' },
]

describe('exportar com legenda', () => {
  it('Episódio 2: legenda embutida, .srt, .vtt e .m4a gravados, tempos certos', async () => {
    preparar_cena(1)
    preparar_cena(2, 2.5)
    const job = await exportar({ num_cenas: 2, episodio: 2, ordens: [1, 2], multi_episodio: true, cenas: cenas_com_fala })
    expect(job.status).toBe('concluido')

    const concat = chamadas.find((a) => a.includes('concat'))!
    expect(concat).toContain('mov_text')
    expect(concat).toContain('language=por')
    expect(concat.filter((a) => a === '-i')).toHaveLength(2)
    const srt_entrada = concat[concat.lastIndexOf('-i') + 1]
    expect(srt_entrada.endsWith('.srt')).toBe(true)
    expect(concat.join(' ')).toContain('-map 0:v -map 0:a -map 1:s')

    const p = pasta_projeto()
    for (const f of ['video_final_ep2.mp4', 'video_final_ep2.srt', 'video_final_ep2.vtt', 'video_final_ep2.m4a']) {
      expect(existsSync(path.join(p, f)), f).toBe(true)
    }
    const srt = readFileSync(path.join(p, 'video_final_ep2.srt'), 'utf8')
    expect(srt).toContain('00:00:04,000 --> 00:00:06,500')
    expect(srt).toContain('Olá mundo')
    expect(readFileSync(path.join(p, 'video_final_ep2.vtt'), 'utf8')).toContain('00:00:04.000 --> 00:00:06.500')
    expect(readdirSync(p).filter((f) => f.includes('.tmp'))).toEqual([])

    const extracao = chamadas[chamadas.length - 1]
    expect(extracao).toContain('-vn')
    expect(extracao.join(' ')).toContain('-c:a copy')
  })

  it('Sem falas: sem faixa de legenda e sem .srt', async () => {
    preparar_cena(1)
    const job = await exportar({ num_cenas: 1, cenas: [{ ordem: 1, texto_fala: '', descricao: '' }] })
    expect(job.status).toBe('concluido')
    const concat = chamadas.find((a) => a.includes('concat'))!
    expect(concat).not.toContain('mov_text')
    expect(concat.filter((a) => a === '-i')).toHaveLength(1)
    const p = pasta_projeto()
    expect(existsSync(path.join(p, 'video_final.srt'))).toBe(false)
    expect(existsSync(path.join(p, 'video_final.vtt'))).toBe(false)
    expect(existsSync(path.join(p, 'video_final.m4a'))).toBe(true)
  })

  it('Falha do ffmpeg no concat preserva o .srt anterior', async () => {
    preparar_cena(1)
    preparar_cena(2, 2.5)
    writeFileSync(path.join(pasta_projeto(), 'video_final.srt'), 'ANTIGO')
    falhar_concat = true
    const job = await exportar({ num_cenas: 2, cenas: cenas_com_fala })
    expect(job.status).toBe('erro')
    expect(readFileSync(path.join(pasta_projeto(), 'video_final.srt'), 'utf8')).toBe('ANTIGO')
    expect(readdirSync(pasta_projeto()).filter((f) => f.includes('.tmp'))).toEqual([])
  })
})
