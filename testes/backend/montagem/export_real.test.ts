// narracao-primeiro · 6.6 · Export real: render de 3 s da linha do tempo + normalização de volume
// (pulado sem ffmpeg ou sem o navegador do render instalado no painel Ferramentas).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { probes_reais } from '../../../backend/ferramentas/ferramentas'
import { criar_executar_ffmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { criar_manipulador_exportar } from '../../../backend/montagem/job_exportar'
import { rodar_job } from '../../apoio/rodar_job'
import { ffmpeg_real, sondar_arquivo } from '../../apoio/ffmpeg_real'

const ffmpeg = ffmpeg_real()
const navegador = probes_reais().navegador_render_binario?.() ?? null
const workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-exp-real-'))
const pasta = path.join(workspace, 'projetos', 'real')

beforeAll(() => {
  if (!ffmpeg || !navegador) return
  execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=1:size=540x960:rate=1', '-frames:v', '1', path.join(workspace, 'imagem.png')])
}, 60_000)
afterAll(() => rmSync(workspace, { recursive: true, force: true }))

describe.skipIf(!ffmpeg || !navegador)('export real (render + normalização)', () => {
  it('3 s: uma faixa de vídeo, uma de áudio, 3 s ± 0,3, loudness perto de -14 LUFS e arquivos ao lado', async () => {
    mkdirSync(path.join(pasta, 'cena_1'), { recursive: true })
    copyFileSync(path.join(workspace, 'imagem.png'), path.join(pasta, 'cena_1', 'imagem.png'))
    execFileSync(ffmpeg!, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=24000', '-af', 'volume=0.05', '-ac', '1', path.join(pasta, 'cena_1', 'audio.wav')])
    const linha_do_tempo = {
      versao: 1, fps: 30, largura: 1080, altura: 1920, duracao_s: 3,
      estilo_legenda: { fonte: 'Inter', cor_texto: '#FFFFFF', cor_destaque: '#F5B700', posicao: 'baixo', max_palavras: 4 },
      trilhas: [
        { id: 'c', tipo: 'cenas', itens: [{ id: 'i1', cena_id: 'c1', inicio_s: 0, fim_s: 3, visual: { tipo: 'imagem', arquivo: 'cena_1/imagem.png', movimento: 'zoom_in' } }] },
        { id: 'n', tipo: 'narracao', itens: [{ id: 'n1', cena_id: 'c1', inicio_s: 0, fim_s: 3, arquivo: 'cena_1/audio.wav', volume: 1 }] },
        { id: 'l', tipo: 'legenda', itens: [{ id: 'l1', cena_id: 'c1', inicio_s: 0.5, fim_s: 2.5, palavras: [{ texto: 'Olá', inicio_s: 0.5, fim_s: 1.5 }, { texto: 'mundo', inicio_s: 1.5, fim_s: 2.5 }] }] },
      ],
    }
    const banco = abrir_banco(':memory:')
    try {
      const job = await rodar_job(
        banco, 'exportar',
        criar_manipulador_exportar({ ffmpeg: criar_executar_ffmpeg(ffmpeg!), sondar: async () => null }),
        { alias: 'real', workspace, linha_do_tempo },
      )
      expect(job.status, String(job.mensagem)).toBe('concluido')
      const final = path.join(pasta, 'video_final.mp4')
      const sonda = sondar_arquivo(ffmpeg!, final)
      expect(sonda.streams.filter((s) => s.codec_type === 'video')).toHaveLength(1)
      expect(sonda.streams.filter((s) => s.codec_type === 'audio')).toHaveLength(1)
      expect(sonda.streams.some((s) => s.codec_type === 'subtitle')).toBe(false)
      expect(Math.abs(sonda.duracao - 3)).toBeLessThanOrEqual(0.3)
      const meta = JSON.parse(readFileSync(path.join(pasta, 'video_final.json'), 'utf8')) as { lufs: number }
      expect(meta.lufs).toBeGreaterThan(-16)
      expect(meta.lufs).toBeLessThan(-12)
      for (const ext of ['srt', 'vtt', 'm4a']) expect(existsSync(path.join(pasta, `video_final.${ext}`)), ext).toBe(true)
    } finally {
      banco.close()
    }
  }, 300_000)
})
