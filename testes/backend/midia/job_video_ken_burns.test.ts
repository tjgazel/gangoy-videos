// video-ken-burns · 3.2 · Job de vídeo Ken Burns (design D-4). O `ExecutarFfmpeg` é um fake que
// escreve o arquivo de saída (último argumento), sem processo nem ComfyUI.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  executar_video_ken_burns,
  type DadosVideoKenBurns,
} from '../../../backend/midia/job_video_ken_burns'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { ErroOperacional } from '../../../backend/nucleo/erros'

let workspace: string
let pasta: string

function dados(extra: Partial<DadosVideoKenBurns> = {}): DadosVideoKenBurns {
  return {
    alias: 'proj',
    ordem: 1,
    workspace,
    seed: 'abc123',
    duracao_cena_s: 5,
    resolucao: '720p',
    ...extra,
  }
}

function criar_imagem(): void {
  writeFileSync(path.join(pasta, 'imagem.png'), 'png-falso')
}

beforeEach(() => {
  workspace = mkdtempSync(path.join(tmpdir(), 'gv-video-'))
  pasta = pasta_cena(workspace, 'proj', 1)
  mkdirSync(pasta, { recursive: true })
})

afterEach(() => {
  vi.restoreAllMocks()
  rmSync(workspace, { recursive: true, force: true })
})

describe('executar_video_ken_burns (3.2a)', () => {
  it('video_feliz', async () => {
    criar_imagem()
    const executar: ExecutarFfmpeg = async (args, { ao_progresso_linha }) => {
      ao_progresso_linha?.('frame=60')
      ao_progresso_linha?.('frame=120')
      writeFileSync(args[args.length - 1], 'mp4-falso')
    }
    const progressos: number[] = []
    await executar_video_ken_burns(
      dados(),
      { reportar: (p) => progressos.push(p), signal: new AbortController().signal },
      { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: executar },
    )
    expect(progressos.length).toBeGreaterThan(1)
    expect([...progressos].sort((a, b) => a - b)).toEqual(progressos)
    expect(progressos.at(-1)).toBe(100)
    expect(existsSync(path.join(pasta, 'video.mp4'))).toBe(true)
    expect(existsSync(path.join(pasta, 'video.parcial.mp4'))).toBe(false)
  })

  it('saida_dentro_do_workspace', async () => {
    criar_imagem()
    let saida = ''
    const executar: ExecutarFfmpeg = async (args) => {
      saida = args[args.length - 1]
      writeFileSync(saida, 'mp4-falso')
    }
    await executar_video_ken_burns(
      dados(),
      { reportar: () => {}, signal: new AbortController().signal },
      { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: executar },
    )
    // D1: grava video.tmp.mp4 na pasta da cena (dentro do workspace) e renomeia no sucesso.
    expect(saida).toBe(path.join(pasta, 'video.tmp.mp4'))
    expect(saida.startsWith(workspace)).toBe(true)
    expect(existsSync(path.join(pasta, 'video.mp4'))).toBe(true)
    expect(existsSync(saida)).toBe(false)
  })

  it('args_usam_duracao_clipe', async () => {
    criar_imagem()
    let args_recebidos: string[] = []
    const executar: ExecutarFfmpeg = async (args) => {
      args_recebidos = args
      writeFileSync(args[args.length - 1], 'mp4-falso')
    }
    await executar_video_ken_burns(
      dados({ duracao_cena_s: 5 }),
      { reportar: () => {}, signal: new AbortController().signal },
      { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: executar },
    )
    const i = args_recebidos.indexOf('-frames:v')
    expect(args_recebidos[i + 1]).toBe('120')
  })
})

describe('executar_video_ken_burns, erros (3.2b)', () => {
  it('sem_imagem_erro', async () => {
    const executar = vi.fn<ExecutarFfmpeg>(async () => {})
    await expect(
      executar_video_ken_burns(
        dados(),
        { reportar: () => {}, signal: new AbortController().signal },
        { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: executar },
      ),
    ).rejects.toThrow(/gere a imagem antes/i)
    expect(executar).not.toHaveBeenCalled()
  })

  it('ffmpeg_ausente_erro', async () => {
    criar_imagem()
    const executar = vi.fn<ExecutarFfmpeg>(async () => {})
    await expect(
      executar_video_ken_burns(
        dados(),
        { reportar: () => {}, signal: new AbortController().signal },
        { ffmpeg_binario: () => null, executar_ffmpeg: executar },
      ),
    ).rejects.toThrow(/Ferramentas/)
    expect(executar).not.toHaveBeenCalled()
  })
})

describe('executar_video_ken_burns, cancelamento (3.2c)', () => {
  it('abort_limpa_arquivos', async () => {
    criar_imagem()
    const controlador = new AbortController()
    const executar: ExecutarFfmpeg = (args, { signal }) =>
      new Promise<void>((_resolve, reject) => {
        writeFileSync(args[args.length - 1], 'parcial')
        signal?.addEventListener('abort', () => reject(new Error('vídeo cancelado')), { once: true })
        setTimeout(() => controlador.abort(), 10)
      })
    await expect(
      executar_video_ken_burns(
        dados(),
        { reportar: () => {}, signal: controlador.signal },
        { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: executar },
      ),
    ).rejects.toThrow(/cancelado/)
    expect(existsSync(path.join(pasta, 'video.mp4'))).toBe(false)
    expect(existsSync(path.join(pasta, 'video.parcial.mp4'))).toBe(false)
    expect(readdirSync(pasta).filter((n) => n.includes('.tmp'))).toEqual([])
  })

  it('permission_denied_vira_erro_com_sugestao', async () => {
    criar_imagem()
    const executar: ExecutarFfmpeg = async (args) => {
      writeFileSync(args[args.length - 1], 'parcial')
      throw new Error('video.tmp.mp4: Permission denied')
    }
    const erro = await executar_video_ken_burns(
      dados(),
      { reportar: () => {}, signal: new AbortController().signal },
      { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: executar },
    ).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).sugestao).toContain('/setintegritylevel "(OI)(CI)M"')
    expect(existsSync(path.join(pasta, 'video.mp4'))).toBe(false)
    expect(readdirSync(pasta).filter((n) => n.includes('.tmp'))).toEqual([])
  })

  it('nenhum_fetch_comfyui', async () => {
    const espiao = vi.spyOn(globalThis, 'fetch')
    const ok: ExecutarFfmpeg = async (args) => writeFileSync(args[args.length - 1], 'mp4-falso')
    const sinal = new AbortController().signal
    criar_imagem()
    await executar_video_ken_burns(dados(), { reportar: () => {}, signal: sinal },
      { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: ok })
    await executar_video_ken_burns(dados({ ordem: 2 }), { reportar: () => {}, signal: sinal },
      { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: ok }).catch(() => {})
    await executar_video_ken_burns(dados(), { reportar: () => {}, signal: sinal },
      { ffmpeg_binario: () => null, executar_ffmpeg: ok }).catch(() => {})
    const abortado = new AbortController()
    abortado.abort()
    const cancelavel: ExecutarFfmpeg = async () => { throw new Error('vídeo cancelado') }
    await executar_video_ken_burns(dados(), { reportar: () => {}, signal: abortado.signal },
      { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: cancelavel }).catch(() => {})
    expect(espiao).not.toHaveBeenCalled()
  })
})
