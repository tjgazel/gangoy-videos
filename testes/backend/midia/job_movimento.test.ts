// movimento-real-comfyui · 4.3 · Job `render_movimento` (spec movimento-ia): caminho feliz com
// ComfyUI HTTP fake e ffmpeg fake, cena sem imagem, nó ausente e cancelamento durante a espera.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { criar_manipulador_render_movimento, type DadosRenderMovimento } from '../../../backend/midia/job_movimento'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { workflow_em_portugues } from '../../../backend/comfyui/servico_comfyui'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { executar_como_job, type ApoioJob } from '../../../backend/fila/ciclo_job'
import { criar_relogio_falso } from '../../apoio/relogio_falso'
import { rodar_job } from '../../apoio/rodar_job'
import { BYTES_CLIPE, criar_comfyui_movimento_fake, type ComfyMovimentoFake } from '../../apoio/comfyui_movimento_fake'

let dir_app: string
let workspace: string
let pasta: string
let banco: DatabaseSync
let fake: ComfyMovimentoFake | null = null
let entradas_ffmpeg: string[] = []

// ffmpeg fake: confere a entrada (`-i`) e grava a saída (último argumento).
const ffmpeg_fake: ExecutarFfmpeg = async (args, { ao_progresso_linha }) => {
  const entrada = args[args.indexOf('-i') + 1]
  entradas_ffmpeg.push(readFileSync(entrada, 'utf8'))
  ao_progresso_linha?.('frame=48')
  writeFileSync(args[args.length - 1], 'mp4-falso')
}

function dados(extra: Partial<DadosRenderMovimento> = {}): DadosRenderMovimento {
  return {
    alias: 'proj', ordem: 1, workspace, seed: 'a1b2c3d4e5f6a7b8', duracao_cena_s: 4, resolucao: '720p',
    modo: 'movimento', modelo: 'ltx', prompt: 'a cat, subtle natural motion', negativo: 'blurry',
    fallback_ken_burns: false, ...extra,
  }
}

function deps(url: string, relogio = relogio_real) {
  return {
    url_comfyui: url, relogio, ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: ffmpeg_fake,
    listar_gpus: () => [{ nome: 'GPU fake', vram_total_gb: 24, vram_livre_gb: 20 }], gpu_comfyui: '0',
  }
}

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gv-mov-app-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  rmSync(dir_app, { recursive: true, force: true })
})

beforeEach(() => {
  entradas_ffmpeg = []
  workspace = mkdtempSync(path.join(tmpdir(), 'gv-mov-ws-'))
  pasta = pasta_cena(workspace, 'proj', 1)
  mkdirSync(pasta, { recursive: true })
})

afterEach(async () => {
  await fake?.fechar()
  fake = null
  rmSync(workspace, { recursive: true, force: true })
})

describe('job render_movimento (4.3)', () => {
  it('clipe gerado com ComfyUI fake', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    fake = await criar_comfyui_movimento_fake()
    const final = await rodar_job(banco, 'render_movimento', criar_manipulador_render_movimento(deps(fake.url)), dados())

    expect(final.status).toBe('concluido')
    expect(final.progresso).toBe(100)
    expect(readFileSync(path.join(pasta, 'video.mp4'), 'utf8')).toBe('mp4-falso')
    // O ffmpeg converteu o clipe baixado do /view, e o .webm temporário foi apagado.
    expect(entradas_ffmpeg).toEqual([BYTES_CLIPE.toString('utf8')])
    expect(readdirSync(pasta).sort()).toEqual(['imagem.png', 'video.mp4'])
    // Upload da imagem da cena e workflow LTX usando a imagem enviada.
    expect(fake.uploads).toHaveLength(1)
    expect(fake.uploads[0]).toContain('filename="proj_cena_1.png"')
    expect(fake.prompts).toHaveLength(1)
    for (const p of fake.prompts) expect(workflow_em_portugues(p)).toBe(false)
    const nos = Object.values(fake.prompts[0]) as Array<{ class_type: string; inputs: Record<string, unknown> }>
    expect(nos.map((n) => n.class_type)).toContain('LTXVImgToVideo')
    expect(nos.find((n) => n.class_type === 'LoadImage')?.inputs.image).toBe('gangoy/proj_cena_1.png')
  })

  it('cena sem imagem: erro sem falar com o ComfyUI', async () => {
    fake = await criar_comfyui_movimento_fake()
    const final = await rodar_job(banco, 'render_movimento', criar_manipulador_render_movimento(deps(fake.url)), dados())

    expect(final.status).toBe('erro')
    expect(final.mensagem).toMatch(/imagem/)
    expect(fake.requisicoes).toEqual([])
  })

  it('nó ausente: erro sugerindo atualizar o ComfyUI, sem /prompt', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    fake = await criar_comfyui_movimento_fake({ nos_ausentes: ['Wan22ImageToVideoLatent'] })
    const final = await rodar_job(
      banco, 'render_movimento', criar_manipulador_render_movimento(deps(fake.url)), dados({ modelo: 'wan' }),
    )

    expect(final.status).toBe('erro')
    expect(final.mensagem).toContain('Wan22ImageToVideoLatent')
    expect(final.sugestao).toMatch(/Atualize o ComfyUI/)
    expect(fake.requisicoes).not.toContain('POST /prompt')
    expect(fake.requisicoes).not.toContain('POST /upload/image')
  })

  it('cancelar durante a espera: /interrupt e video.mp4 anterior preservado', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    writeFileSync(path.join(pasta, 'video.mp4'), 'video-anterior')
    fake = await criar_comfyui_movimento_fake({ conclui_no: Infinity })
    const relogio = criar_relogio_falso()
    const manipulador = criar_manipulador_render_movimento(deps(fake.url, relogio))
    const job = criar_job(banco, { nome: 'render_movimento', parametros: dados() })
    const ctl = new AbortController()
    let gerando = 0
    const execucao = executar_como_job({ banco, relogio }, { job_id: job.id, signal: ctl.signal }, (apoio: ApoioJob) =>
      manipulador({
        ...apoio,
        reportar: (progresso, etapa) => {
          if (etapa === 'Gerando movimento') gerando++
          apoio.reportar(progresso, etapa)
        },
      }),
    )

    await vi.waitFor(() => expect(gerando).toBe(1))
    ctl.abort()
    const final = await execucao

    expect(final!.status).toBe('interrompido')
    expect(fake.interrupcoes()).toBe(1)
    expect(readFileSync(path.join(pasta, 'video.mp4'), 'utf8')).toBe('video-anterior')
    expect(existsSync(path.join(pasta, 'clipe.tmp.webm'))).toBe(false)
    expect(entradas_ffmpeg).toEqual([])
  })
})

// movimento-real-comfyui · 5.3: medição real na RTX 5060 Ti (16 GB) — LTX ~20 s, Wan ~790 s por
// cena de 5 s em 720p. O limite da espera é por modelo e folgado; o progresso estimado segue o real.
describe('limites de tempo do movimento', () => {
  it('o Wan tem limite e tempo esperado compatíveis com a medição real', async () => {
    const { LIMITE_MS, ESPERADO_MS } = await import('../../../backend/midia/job_movimento')
    expect(LIMITE_MS.wan).toBeGreaterThanOrEqual(2 * 790_000)
    expect(LIMITE_MS.ltx).toBeGreaterThanOrEqual(300_000)
    expect(ESPERADO_MS.wan).toBeGreaterThanOrEqual(600_000)
    expect(ESPERADO_MS.ltx).toBeLessThan(LIMITE_MS.ltx)
  })
})
