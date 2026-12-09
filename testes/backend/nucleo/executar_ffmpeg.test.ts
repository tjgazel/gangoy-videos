// video-ken-burns · 3.1 · Execução do ffmpeg com progresso e cancelamento (design D-3).
import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { criar_executar_ffmpeg, ler_progresso_ffmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { ErroOperacional } from '../../../backend/nucleo/erros'

describe('ler_progresso_ffmpeg', () => {
  it('ler_progresso_ffmpeg_50', () => {
    expect(ler_progresso_ffmpeg('frame=60', 120)).toBe(50)
  })

  it('ler_progresso_ffmpeg_teto', () => {
    expect(ler_progresso_ffmpeg('frame=120', 120)).toBe(99)
    expect(ler_progresso_ffmpeg('frame=500', 120)).toBe(99)
  })

  it('ler_progresso_ffmpeg_ignora', () => {
    expect(ler_progresso_ffmpeg('fps=24.0', 120)).toBeNull()
  })
})

const FAKE = path.join(__dirname, '..', '..', 'fixtures', 'ffmpeg_fake.mjs')
const executar = criar_executar_ffmpeg(process.execPath, [FAKE])

describe('criar_executar_ffmpeg (fake)', () => {
  it('fake_reporta_linhas', async () => {
    const linhas: string[] = []
    await executar([], { ao_progresso_linha: (linha) => linhas.push(linha) })
    expect(linhas.some((linha) => linha.includes('frame=60'))).toBe(true)
  })

  // estudar-referencias · D7 · cada linha do stderr chega ao callback, mesmo na falha.
  it('ao_stderr_linha_recebe_linhas', async () => {
    const linhas: string[] = []
    await expect(executar(['--falha'], { ao_stderr_linha: (linha) => linhas.push(linha) })).rejects.toBeInstanceOf(
      ErroOperacional,
    )
    expect(linhas).toContain('erro simulado do ffmpeg fake')
  })

  it('codigo_diferente_de_zero', async () => {
    const rejeicao = executar(['--falha'], {})
    await expect(rejeicao).rejects.toBeInstanceOf(ErroOperacional)
    await expect(rejeicao).rejects.toThrow(/ffmpeg.*código 3/)
  })
})

// Espera até `process.kill(pid, 0)` lançar ESRCH (processo morto) ou estourar o prazo.
async function esperar_morte(pid: number, prazo_ms: number): Promise<boolean> {
  const limite = Date.now() + prazo_ms
  while (Date.now() < limite) {
    try {
      process.kill(pid, 0)
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ESRCH') return true
      throw erro
    }
    await new Promise((r) => setTimeout(r, 50))
  }
  return false
}

describe('criar_executar_ffmpeg (cancelamento)', () => {
  it('abort_mata_processo', async () => {
    const ctl = new AbortController()
    let pid = 0
    const execucao = executar(['--longo'], {
      signal: ctl.signal,
      ao_progresso_linha: (linha) => {
        const achado = /^pid=(\d+)/.exec(linha)
        if (achado) {
          pid = Number(achado[1])
          ctl.abort()
        }
      },
    })
    await expect(execucao).rejects.toThrow(/cancelado/)
    expect(pid).toBeGreaterThan(0)
    expect(await esperar_morte(pid, 2000)).toBe(true)
  }, 5000)

  it('abort_antes_de_iniciar', async () => {
    const linhas: string[] = []
    const rejeicao = executar([], { signal: AbortSignal.abort(), ao_progresso_linha: (l) => linhas.push(l) })
    await expect(rejeicao).rejects.toThrow(/cancelado/)
    // Se o fake tivesse rodado, imprimiria frame=… neste intervalo.
    await new Promise((r) => setTimeout(r, 500))
    expect(linhas).toEqual([])
  })
})
