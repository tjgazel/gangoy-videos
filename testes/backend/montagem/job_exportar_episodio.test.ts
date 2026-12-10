// narracao-primeiro · 6.6 · Exportação por episódio (export-video: "Exportação por episódio").
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_exportar, nome_final } from '../../../backend/montagem/job_exportar'
import { rodar_job } from '../../apoio/rodar_job'
import { ffmpeg_fake, gravar_arquivos_da_linha, linha_exemplo, renderizador_fake, type Registro } from '../../apoio/exportar_fakes'

let dir_app: string
let workspace: string
let banco: DatabaseSync
let registro: Registro
const pasta = () => path.join(workspace, 'projetos', 'meu-video')

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-ep-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-ep-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  rmSync(dir_app, { recursive: true, force: true })
  rmSync(workspace, { recursive: true, force: true })
})
beforeEach(() => {
  rmSync(pasta(), { recursive: true, force: true })
  registro = { render: [], ffmpeg: [] }
})

const exportar = (parametros: Record<string, unknown>) =>
  rodar_job(banco, 'exportar', criar_manipulador_exportar({ renderizar: renderizador_fake(registro), ffmpeg: ffmpeg_fake(registro), sondar: async () => 1 }), {
    alias: 'meu-video', workspace, ...parametros,
  })

describe('exportar por episódio', () => {
  it('nome_final: sufixo só com episódio e multi', () => {
    expect(nome_final(2, true)).toBe('video_final_ep2')
    expect(nome_final(1, false)).toBe('video_final')
    expect(nome_final()).toBe('video_final')
  })

  it('Dois episódios, dois arquivos: só video_final_ep2.* a partir da linha do episódio 2', async () => {
    const linha_ep2 = linha_exemplo('cena_ep2')
    gravar_arquivos_da_linha(pasta(), linha_ep2)
    const job = await exportar({ episodio: 2, multi_episodio: true, linha_do_tempo: linha_ep2 })
    expect(job.status, String(job.mensagem)).toBe('concluido')
    expect(registro.render).toHaveLength(1)
    expect(registro.render[0].linha_do_tempo).toEqual(linha_ep2)
    for (const ext of ['mp4', 'json', 'srt', 'vtt', 'm4a']) expect(existsSync(path.join(pasta(), `video_final_ep2.${ext}`)), ext).toBe(true)
    expect(existsSync(path.join(pasta(), 'video_final.mp4'))).toBe(false)
    expect(existsSync(path.join(pasta(), 'video_final_ep1.mp4'))).toBe(false)
    for (const args of registro.ffmpeg) expect(args.join(' ')).not.toContain('mov_text')
  })

  it('Um episódio só: sem episodio, video_final.mp4', async () => {
    gravar_arquivos_da_linha(pasta(), linha_exemplo())
    const job = await exportar({ linha_do_tempo: linha_exemplo() })
    expect(job.status, String(job.mensagem)).toBe('concluido')
    expect(existsSync(path.join(pasta(), 'video_final.mp4'))).toBe(true)
    expect(existsSync(path.join(pasta(), 'video_final.json'))).toBe(true)
  })
})
