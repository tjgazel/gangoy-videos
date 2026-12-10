// movimento-real-comfyui · 4.4 · Falta de VRAM no `render_movimento` (spec movimento-ia, D10):
// VRAM livre abaixo do mínimo com fallback → Ken Burns sem /prompt; OOM no histórico sem
// fallback → erro "Faltou memória de vídeo" com sugestão; OOM com fallback → Ken Burns.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import {
  criar_manipulador_render_movimento,
  type DadosRenderMovimento,
  type DepsRenderMovimento,
} from '../../../backend/midia/job_movimento'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { relogio_real } from '../../../backend/nucleo/relogio'
import type { ManipuladorJob } from '../../../backend/fila/ciclo_job'
import { na_url, rodar_job } from '../../apoio/rodar_job'
import { criar_comfyui_movimento_fake, type ComfyMovimentoFake } from '../../apoio/comfyui_movimento_fake'

let dir_app: string
let workspace: string
let pasta: string
let banco: DatabaseSync
let fake: ComfyMovimentoFake | null = null
let etapas: Array<string | null | undefined> = []

const ffmpeg_fake: ExecutarFfmpeg = async (args) => {
  writeFileSync(args[args.length - 1], 'mp4-falso')
}

function dados(extra: Partial<DadosRenderMovimento> = {}): DadosRenderMovimento {
  return {
    alias: 'proj', ordem: 1, workspace, seed: 'a1b2c3d4e5f6a7b8', duracao_cena_s: 4, resolucao: '720p',
    modo: 'movimento', modelo: 'wan', prompt: 'um gato', negativo: '', fallback_ken_burns: true, ...extra,
  }
}

// kits-e-motores · 3.6 (D8) · A VRAM conferida é a da placa do job (a 1).
function mov(url: string, vram_livre_gb: number): ManipuladorJob {
  return na_url(url, criar_manipulador_render_movimento(deps(vram_livre_gb)), '1')
}

function deps(vram_livre_gb: number): DepsRenderMovimento {
  return {
    relogio: relogio_real, ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: ffmpeg_fake,
    listar_gpus: () => [
      { nome: 'GPU 0', vram_total_gb: 24, vram_livre_gb: 20 },
      { nome: 'GPU 1', vram_total_gb: 12, vram_livre_gb },
    ],
  }
}

// Guarda as etapas reportadas.
function com_etapas(m: ManipuladorJob): ManipuladorJob {
  return (apoio) => m({ ...apoio, reportar: (p, e) => { etapas.push(e); apoio.reportar(p, e) } })
}

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gv-movv-app-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  rmSync(dir_app, { recursive: true, force: true })
})

beforeEach(() => {
  etapas = []
  workspace = mkdtempSync(path.join(tmpdir(), 'gv-movv-ws-'))
  pasta = pasta_cena(workspace, 'proj', 1)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
})

afterEach(async () => {
  await fake?.fechar()
  fake = null
  rmSync(workspace, { recursive: true, force: true })
})

describe('render_movimento: falta de VRAM (4.4)', () => {
  it('VRAM abaixo do mínimo com fallback: Ken Burns sem /prompt', async () => {
    fake = await criar_comfyui_movimento_fake()
    const m = com_etapas(mov(fake.url, 2))
    const final = await rodar_job(banco, 'render_movimento', m, dados())

    expect(final.status).toBe('concluido')
    expect(fake.requisicoes).not.toContain('POST /prompt')
    expect(readFileSync(path.join(pasta, 'video.mp4'), 'utf8')).toBe('mp4-falso')
    expect(etapas).toContain('Ken Burns (sem VRAM)')
  })

  it('VRAM abaixo do mínimo sem fallback: erro sem /prompt', async () => {
    fake = await criar_comfyui_movimento_fake()
    const final = await rodar_job(
      banco, 'render_movimento', mov(fake.url, 2), dados({ fallback_ken_burns: false }),
    )

    expect(final.status).toBe('erro')
    expect(final.mensagem).toBe('Faltou memória de vídeo para o Wan 2.2 14B.')
    expect(fake.requisicoes).not.toContain('POST /prompt')
  })

  it('kits-e-motores 2.4 · mínimo de 12 GB: 11,9 GB livre → erro sem /prompt', async () => {
    fake = await criar_comfyui_movimento_fake()
    const final = await rodar_job(
      banco, 'render_movimento', mov(fake.url, 11.9), dados({ fallback_ken_burns: false }),
    )

    expect(final.status).toBe('erro')
    expect(final.mensagem).toBe('Faltou memória de vídeo para o Wan 2.2 14B.')
    expect(fake.requisicoes).not.toContain('POST /prompt')
  })

  it('kits-e-motores 2.4 · mínimo de 12 GB: 12 GB livre → segue para o ComfyUI', async () => {
    fake = await criar_comfyui_movimento_fake()
    const final = await rodar_job(
      banco, 'render_movimento', mov(fake.url, 12), dados({ fallback_ken_burns: false }),
    )

    expect(final.status).toBe('concluido')
    expect(fake.requisicoes).toContain('POST /prompt')
  })

  it('OOM no histórico sem fallback: erro com sugestão', async () => {
    fake = await criar_comfyui_movimento_fake({ erro_historico: 'torch.OutOfMemoryError: CUDA out of memory.' })
    const final = await rodar_job(
      banco, 'render_movimento', mov(fake.url, 20), dados({ fallback_ken_burns: false }),
    )

    expect(final.status).toBe('erro')
    expect(final.mensagem).toMatch(/Faltou memória de vídeo/)
    expect(final.sugestao).toBe('Use Ken Burns ou espere o Ollama liberar a GPU.')
    expect(fake.requisicoes).toContain('POST /prompt')
  })

  it('OOM no histórico com fallback: Ken Burns', async () => {
    fake = await criar_comfyui_movimento_fake({ erro_historico: 'CUDA out of memory' })
    const m = com_etapas(mov(fake.url, 20))
    const final = await rodar_job(banco, 'render_movimento', m, dados())

    expect(final.status).toBe('concluido')
    expect(etapas.at(-1)).toBe('Ken Burns (sem VRAM)')
    expect(readFileSync(path.join(pasta, 'video.mp4'), 'utf8')).toBe('mp4-falso')
  })
})
