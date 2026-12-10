// narracao-primeiro · 6.4 · Legenda e áudio ao lado do final (export-video): .srt/.vtt pela trilha `legenda`,
// sem faixa mov_text no MP4, `.m4a` com o áudio normalizado.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_exportar } from '../../../backend/montagem/job_exportar'
import { rodar_job } from '../../apoio/rodar_job'
import { ffmpeg_fake, gravar_arquivos_da_linha, linha_exemplo, renderizador_fake, type Registro } from '../../apoio/exportar_fakes'

let dir_app: string
let workspace: string
let banco: DatabaseSync
let registro: Registro
const pasta = () => path.join(workspace, 'projetos', 'meu-video')

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-leg-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-leg-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  rmSync(dir_app, { recursive: true, force: true })
  rmSync(workspace, { recursive: true, force: true })
})
beforeEach(() => {
  rmSync(pasta(), { recursive: true, force: true })
  gravar_arquivos_da_linha(pasta(), linha_exemplo())
  registro = { render: [], ffmpeg: [] }
})

const exportar = (linha = linha_exemplo()) =>
  rodar_job(banco, 'exportar', criar_manipulador_exportar({ renderizar: renderizador_fake(registro), ffmpeg: ffmpeg_fake(registro), sondar: async () => 10 }), {
    alias: 'meu-video', workspace, linha_do_tempo: linha,
  })

describe('job exportar — legenda e áudio ao lado do final', () => {
  it('Tempos da legenda pela fala: .srt 00:00:04,100 → 00:00:05,350 e .vtt com os mesmos tempos', async () => {
    const job = await exportar()
    expect(job.status, String(job.mensagem)).toBe('concluido')
    const srt = readFileSync(path.join(pasta(), 'video_final.srt'), 'utf8')
    expect(srt).toBe('1\n00:00:04,100 --> 00:00:05,350\nOlá, mundo.\n')
    const vtt = readFileSync(path.join(pasta(), 'video_final.vtt'), 'utf8')
    expect(vtt).toBe('WEBVTT\n\n00:00:04.100 --> 00:00:05.350\nOlá, mundo.\n')
  })

  it('o ffmpeg não recebe faixa mov_text nem mapeia legenda, e o .m4a é gravado ao lado', async () => {
    await exportar()
    expect(registro.ffmpeg.length).toBeGreaterThan(0)
    for (const args of registro.ffmpeg) {
      expect(args.join(' ')).not.toContain('mov_text')
      expect(args).not.toContain('-c:s')
    }
    expect(existsSync(path.join(pasta(), 'video_final.m4a'))).toBe(true)
    const m4a = registro.ffmpeg.find((a) => a.includes('-vn'))!
    expect(m4a).toContain('-vn')
  })

  it('sem blocos na trilha legenda: não deixa .srt/.vtt (nem os de uma exportação anterior)', async () => {
    await exportar()
    const sem = linha_exemplo()
    sem.trilhas = sem.trilhas.map((t) => (t.tipo === 'legenda' ? { ...t, itens: [] } : t))
    const job = await exportar(sem)
    expect(job.status).toBe('concluido')
    expect(existsSync(path.join(pasta(), 'video_final.srt'))).toBe(false)
    expect(existsSync(path.join(pasta(), 'video_final.vtt'))).toBe(false)
  })
})
