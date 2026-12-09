// voz-e-montagem-na-tela · 3.5a/3.5b · Export com o ffmpeg real (pulado sem o binário em ferramentas/).
import { afterAll, describe, expect, it } from 'vitest'
import { existsSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_exportar } from '../../../backend/montagem/job_exportar'
import { rodar_job } from '../../apoio/rodar_job'
import { ffmpeg_real, gerar_insumos_reais, sondar_arquivo, type InsumosReais } from '../../apoio/ffmpeg_real'

const ffmpeg = ffmpeg_real()
let insumos: InsumosReais | null = null

afterAll(() => {
  if (insumos) rmSync(insumos.workspace, { recursive: true, force: true })
})

describe.skipIf(!ffmpeg)('export com ffmpeg real', () => {
  it('gera_insumos: 2 clipes testsrc e 1 sine, todos com tamanho > 0', async () => {
    insumos = await gerar_insumos_reais(ffmpeg!)
    for (const arquivo of [...insumos.clipes, insumos.audio]) {
      expect(existsSync(arquivo), arquivo).toBe(true)
      expect(statSync(arquivo).size).toBeGreaterThan(0)
    }
  })

  it('export_real_tem_video_e_audio: uma faixa de vídeo, uma de áudio e 4 s ± 0,2', async () => {
    insumos ??= await gerar_insumos_reais(ffmpeg!)
    const banco = abrir_banco(':memory:')
    try {
      const job = await rodar_job(banco, 'exportar', criar_manipulador_exportar(), {
        alias: insumos.alias,
        num_cenas: 2,
        workspace: insumos.workspace,
      })
      expect(job.status, String(job.mensagem)).toBe('concluido')
    } finally {
      banco.close()
    }
    const final = path.join(insumos.pasta_projeto, 'video_final.mp4')
    expect(existsSync(final)).toBe(true)
    const sonda = sondar_arquivo(ffmpeg!, final)
    expect(sonda.streams.filter((s) => s.codec_type === 'video')).toHaveLength(1)
    expect(sonda.streams.filter((s) => s.codec_type === 'audio')).toHaveLength(1)
    expect(Math.abs(sonda.duracao - 4)).toBeLessThanOrEqual(0.2)
    expect(existsSync(path.join(insumos.pasta_projeto, 'video_final.json'))).toBe(true)
  }, 60_000)
})
