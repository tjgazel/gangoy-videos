// episodios-e-documento · 5.1 · Job exportar por episódio (export-video: Exportação por episódio).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_exportar, nome_final, type FuncaoFfmpeg } from '../../../backend/montagem/job_exportar'
import { rodar_job } from '../../apoio/rodar_job'

let dir_app: string
let workspace: string
let banco: DatabaseSync

const pasta_projeto = () => path.join(workspace, 'projetos', 'meu-video')

function preparar_cena(ordem: number): void {
  const pasta = path.join(pasta_projeto(), `cena_${ordem}`)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, 'video.mp4'), Buffer.from(`FAKE_${ordem}`))
}

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-ep-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-ep-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
  writeFileSync(args[args.length - 1], Buffer.from('MP4'))
}

function exportar(parametros: Record<string, unknown>) {
  return rodar_job(banco, 'exportar', criar_manipulador_exportar({ ffmpeg: ffmpeg_fake, sondar: async () => 1 }), {
    alias: 'meu-video',
    workspace,
    ...parametros,
  })
}

describe('exportar por episódio', () => {
  it('nome_final: sufixo só com episódio e multi', () => {
    expect(nome_final(2, true)).toBe('video_final_ep2')
    expect(nome_final(1, false)).toBe('video_final')
    expect(nome_final()).toBe('video_final')
  })

  it('Dois episódios, dois arquivos: ordens [3], episodio 2, multi', async () => {
    preparar_cena(3)
    const job = await exportar({ num_cenas: 1, episodio: 2, ordens: [3], multi_episodio: true })
    expect(job.status).toBe('concluido')
    expect(existsSync(path.join(pasta_projeto(), 'video_final_ep2.mp4'))).toBe(true)
    expect(existsSync(path.join(pasta_projeto(), 'video_final_ep2.json'))).toBe(true)
    expect(existsSync(path.join(pasta_projeto(), 'video_final.mp4'))).toBe(false)
    const lista = readFileSync(path.join(pasta_projeto(), 'lista_clipes_ep2.txt'), 'utf8')
    expect(lista).toBe("file 'cena_3/completo.mp4'\n")
  })

  it('Um episódio só: sem episodio, video_final.mp4', async () => {
    for (const o of [1, 2]) preparar_cena(o)
    const job = await exportar({ num_cenas: 2 })
    expect(job.status).toBe('concluido')
    expect(existsSync(path.join(pasta_projeto(), 'video_final.mp4'))).toBe(true)
    expect(existsSync(path.join(pasta_projeto(), 'video_final.json'))).toBe(true)
    expect(readFileSync(path.join(pasta_projeto(), 'lista_clipes.txt'), 'utf8')).toContain('cena_2')
  })
})
