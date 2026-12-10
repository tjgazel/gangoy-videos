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
import { na_url, rodar_job } from '../../apoio/rodar_job'
import { url_da_placa } from '../../../backend/fila/agendador_gpu'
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
    modo: 'movimento', modelo: 'wan', prompt: 'a cat, subtle natural motion', negativo: 'blurry',
    fallback_ken_burns: false, ...extra,
  }
}

function deps(relogio = relogio_real) {
  return {
    relogio, ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: ffmpeg_fake,
    listar_gpus: () => [{ nome: 'GPU fake', vram_total_gb: 24, vram_livre_gb: 20 }],
  }
}

// kits-e-motores · 3.6 (D8) · Manipulador falando com o ComfyUI falso no lugar da URL da placa.
function mov(url: string, relogio = relogio_real) {
  return na_url(url, criar_manipulador_render_movimento(deps(relogio)), '0')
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
    const final = await rodar_job(banco, 'render_movimento', mov(fake.url), dados())

    expect(final.status).toBe('concluido')
    expect(final.progresso).toBe(100)
    expect(readFileSync(path.join(pasta, 'video.mp4'), 'utf8')).toBe('mp4-falso')
    // O ffmpeg converteu o clipe baixado do /view, e o .webm temporário foi apagado.
    expect(entradas_ffmpeg).toEqual([BYTES_CLIPE.toString('utf8')])
    expect(readdirSync(pasta).sort()).toEqual(['imagem.png', 'video.mp4'])
    // Upload da imagem da cena e workflow do Wan 14B usando a imagem enviada.
    expect(fake.uploads).toHaveLength(1)
    expect(fake.uploads[0]).toContain('filename="proj_cena_1.png"')
    expect(fake.prompts).toHaveLength(1)
    for (const p of fake.prompts) expect(workflow_em_portugues(p)).toBe(false)
    const nos = Object.values(fake.prompts[0]) as Array<{ class_type: string; inputs: Record<string, unknown> }>
    expect(nos.map((n) => n.class_type)).toContain('WanImageToVideo')
    expect(nos.find((n) => n.class_type === 'LoadImage')?.inputs.image).toBe('gangoy/proj_cena_1.png')
  })

  it('cena sem imagem: erro sem falar com o ComfyUI', async () => {
    fake = await criar_comfyui_movimento_fake()
    const final = await rodar_job(banco, 'render_movimento', mov(fake.url), dados())

    expect(final.status).toBe('erro')
    expect(final.mensagem).toMatch(/imagem/)
    expect(fake.requisicoes).toEqual([])
  })

  it('Nó ausente: fake sem WanImageToVideo → erro pt-BR sugerindo atualizar o ComfyUI no painel Ferramentas, sem /prompt', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    fake = await criar_comfyui_movimento_fake({ nos_ausentes: ['WanImageToVideo'] })
    const final = await rodar_job(
      banco, 'render_movimento', mov(fake.url), dados({ modelo: 'wan' }),
    )

    expect(final.status).toBe('erro')
    expect(final.mensagem).toBe('O ComfyUI não tem os nós de que o Wan 2.2 14B precisa: WanImageToVideo.')
    expect(final.sugestao).toBe('Atualize o ComfyUI pelo painel Ferramentas e tente de novo.')
    expect(fake.requisicoes).not.toContain('POST /prompt')
    expect(fake.requisicoes).not.toContain('POST /upload/image')
  })

  it('cancelar durante a espera: /interrupt e video.mp4 anterior preservado', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    writeFileSync(path.join(pasta, 'video.mp4'), 'video-anterior')
    fake = await criar_comfyui_movimento_fake({ conclui_no: Infinity })
    const relogio = criar_relogio_falso()
    const manipulador = mov(fake.url, relogio)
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

// kits-e-motores · D5: Wan 2.2 14B em 832x480 com 4 passos, ~75 s (GPU 0) a ~138 s (GPU 1) por
// cena de 5 s (testes-vram.md, caso 3). O limite da espera é folgado; o progresso segue o real.
describe('limites de tempo do movimento', () => {
  it('o Wan 14B tem limite e tempo esperado compatíveis com a medição real', async () => {
    const { LIMITE_MS, ESPERADO_MS } = await import('../../../backend/midia/job_movimento')
    expect(ESPERADO_MS.wan).toBeGreaterThanOrEqual(75_000)
    expect(LIMITE_MS.wan).toBeGreaterThanOrEqual(4 * 138_000)
    expect(ESPERADO_MS.wan).toBeLessThan(LIMITE_MS.wan)
  })
})

// kits-e-motores · 3.6 (D8) · URL e VRAM da placa gravada no job.
describe('kits-e-motores 3.6 — placa do job no render_movimento', () => {
  const duas_placas = () => [
    { nome: 'GPU 0', vram_total_gb: 24, vram_livre_gb: 20 },
    { nome: 'GPU 1', vram_total_gb: 12, vram_livre_gb: 2 },
  ]
  const manipulador_duas = () => criar_manipulador_render_movimento({ ...deps(), listar_gpus: duas_placas })

  it('job na placa 1 com a lista ["0","1"]: URL da porta 8189 e VRAM conferida na placa 1', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    fake = await criar_comfyui_movimento_fake()
    const lista = ['0', '1']
    const job = criar_job(banco, { nome: 'render_movimento', parametros: dados() })
    let url: string | null | undefined
    const final = await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal, gpu: '1', url_placa: (g) => url_da_placa(g ?? '', lista) },
      (apoio) => {
        url = apoio.url_comfyui
        return manipulador_duas()({ ...apoio, url_comfyui: fake!.url })
      },
    )
    expect(url).toBe('http://127.0.0.1:8189')
    // Placa 1 com 2 GB livres (mínimo 12) e sem fallback: erro de VRAM, sem pedir nada ao ComfyUI.
    expect(final!.status).toBe('erro')
    expect(final!.mensagem).toBe('Faltou memória de vídeo para o Wan 2.2 14B.')
    expect(fake.requisicoes).not.toContain('POST /prompt')
  })

  it('a mesma GPU com folga na placa 0 gera o clipe', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    fake = await criar_comfyui_movimento_fake()
    const final = await rodar_job(banco, 'render_movimento', na_url(fake.url, manipulador_duas(), '0'), dados())
    expect(final.status).toBe('concluido')
  })

  it('placa fora da lista (job na 0, lista ["1"]): erro pt-BR pedindo para tentar de novo', async () => {
    writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
    const lista = ['1']
    const job = criar_job(banco, { nome: 'render_movimento', parametros: dados() })
    const final = await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal, gpu: '0', url_placa: (g) => url_da_placa(g ?? '', lista) },
      manipulador_duas(),
    )
    expect(final!.status).toBe('erro')
    expect(final!.mensagem).toBe('A placa 0 não está mais na lista do ComfyUI.')
    expect(final!.sugestao).toBe('Tente de novo: o job volta para a fila e pega uma placa ativa.')
  })
})
