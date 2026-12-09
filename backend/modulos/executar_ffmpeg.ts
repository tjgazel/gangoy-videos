// video-ken-burns · design D-3 · Execução do ffmpeg com progresso e cancelamento.
// Concentra a execução de processos do ffmpeg (e, depois, do ffprobe) do backend.
import { execFile, spawn } from 'node:child_process'
import path from 'node:path'
import { ErroOperacional } from './erros'
import { erro_de_permissao } from './permissoes'

// Converte uma linha do ffmpeg (`-progress pipe:1` ou a linha de status) em percentual.
// `frame=K` com N frames no total vira `min(99, round(100*K/N))`: o 100 só vem no sucesso.
// Linhas sem `frame=` (ex.: `fps=24.0`) devolvem `null`. Função pura.
export function ler_progresso_ffmpeg(linha: string, total_frames: number): number | null {
  const achado = /^\s*frame=\s*(\d+)/.exec(linha)
  if (!achado || !(total_frames > 0)) return null
  const frame = Number(achado[1])
  return Math.min(99, Math.round((100 * frame) / total_frames))
}

export interface OpcoesExecutarFfmpeg {
  signal?: AbortSignal
  // Chamado a cada linha completa do stdout (com `-progress pipe:1`, as linhas `frame=…`).
  ao_progresso_linha?: (linha: string) => void
  // estudar-referencias · D7 · Chamado a cada linha completa do stderr (onde `showinfo`,
  // `ebur128` e `silencedetect` escrevem). Não muda o log das últimas linhas em falha.
  ao_stderr_linha?: (linha: string) => void
  // Diretório de trabalho do processo (padrão: o do servidor).
  cwd?: string
}

// Tipo injetável: os jobs recebem um `ExecutarFfmpeg` e os testes trocam por um fake.
export type ExecutarFfmpeg = (args: string[], opcoes: OpcoesExecutarFfmpeg) => Promise<void>

// Quantas linhas finais do stderr vão para o log quando o ffmpeg falha.
const LINHAS_STDERR_LOG = 20

// Implementação real: `execFile` sem shell. `args_prefixo` vem antes dos `args` e permite o
// "ffmpeg fake" dos testes (`process.execPath` + `testes/fixtures/ffmpeg_fake.mjs`).
// Cancelamento: `signal` já abortado rejeita sem criar o processo; abort no meio mata o processo
// (`kill` e, no Windows, `taskkill /T /F` para levar a árvore junto) e rejeita com
// "vídeo cancelado", mesmo que o `close` venha com código ≠ 0.
export function criar_executar_ffmpeg(binario: string, args_prefixo: string[] = []): ExecutarFfmpeg {
  return (args, opcoes) =>
    new Promise<void>((resolve, reject) => {
      const { signal } = opcoes
      if (signal?.aborted) {
        reject(new Error('vídeo cancelado'))
        return
      }
      let cancelado = false
      const ao_abortar = () => {
        cancelado = true
        matar_processo(filho)
      }
      const filho = execFile(
        binario,
        [...args_prefixo, ...args],
        { cwd: opcoes.cwd, maxBuffer: 64 * 1024 * 1024, windowsHide: true },
        (erro, _stdout, stderr) => {
          signal?.removeEventListener('abort', ao_abortar)
          if (cancelado) {
            reject(new Error('vídeo cancelado'))
            return
          }
          if (!erro) {
            resolve()
            return
          }
          const codigo = (erro as { code?: unknown }).code
          const fim_stderr = String(stderr ?? '').trim().split(/\r?\n/).slice(-LINHAS_STDERR_LOG).join('\n')
          console.error(`[ffmpeg] falhou (código ${String(codigo)}):\n${fim_stderr}`)
          // permissao-na-origem · D4: "Permission denied" no stderr vira o erro de permissão padronizado.
          const sem_permissao = erro_de_permissao(fim_stderr)
          if (sem_permissao) {
            reject(sem_permissao)
            return
          }
          reject(
            new ErroOperacional(
              typeof codigo === 'number'
                ? `O ffmpeg terminou com erro (código ${codigo}).`
                : `Não foi possível executar o ffmpeg: ${erro.message}`,
              'Veja o log da API para os detalhes do ffmpeg e tente de novo.',
            ),
          )
        },
      )
      signal?.addEventListener('abort', ao_abortar, { once: true })
      let resto = ''
      filho.stdout?.setEncoding('utf8')
      filho.stdout?.on('data', (pedaco: string) => {
        resto += pedaco
        const linhas = resto.split(/\r?\n/)
        resto = linhas.pop() ?? ''
        for (const linha of linhas) if (linha) opcoes.ao_progresso_linha?.(linha)
      })
      filho.stdout?.on('end', () => {
        if (resto) opcoes.ao_progresso_linha?.(resto)
        resto = ''
      })
      const ao_stderr = opcoes.ao_stderr_linha
      if (ao_stderr) {
        let resto_err = ''
        filho.stderr?.setEncoding('utf8')
        filho.stderr?.on('data', (pedaco: string) => {
          resto_err += pedaco
          const linhas = resto_err.split(/\r?\n|\r/)
          resto_err = linhas.pop() ?? ''
          for (const linha of linhas) ao_stderr(linha)
        })
        filho.stderr?.on('end', () => {
          if (resto_err) ao_stderr(resto_err)
          resto_err = ''
        })
      }
    })
}

// Mata o processo do ffmpeg. No Windows, `kill()` encerra só o PID; o `taskkill /T /F` derruba
// também eventuais filhos. Falha do taskkill (processo já morto) é ignorada.
function matar_processo(filho: ReturnType<typeof execFile>): void {
  filho.kill()
  if (process.platform === 'win32' && filho.pid !== undefined) {
    const taskkill = spawn('taskkill', ['/PID', String(filho.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    taskkill.on('error', () => {})
  }
}

// voz-e-montagem-na-tela · D9 · Sonda de duração (ffprobe). Injetável: os jobs recebem uma
// `FuncaoSondar` e os testes trocam por um fake. Devolve segundos, ou `null` se o ffprobe não
// existir, falhar ou devolver algo que não seja número (a sonda nunca derruba o export).
export type FuncaoSondar = (arquivo: string, signal?: AbortSignal) => Promise<number | null>

// Caminho do ffprobe ao lado do ffmpeg (`ffprobe.exe` no Windows).
export function caminho_ffprobe(ffmpeg_binario: string): string {
  const pasta = path.dirname(ffmpeg_binario)
  const nome = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'
  return path.join(pasta, nome)
}

export function sondar_duracao(ffprobe_binario: string): FuncaoSondar {
  return (arquivo, signal) =>
    new Promise<number | null>((resolve) => {
      if (signal?.aborted) {
        resolve(null)
        return
      }
      execFile(
        ffprobe_binario,
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo],
        { windowsHide: true, signal },
        (erro, stdout) => {
          if (erro) {
            resolve(null)
            return
          }
          const valor = Number(String(stdout).trim())
          resolve(Number.isFinite(valor) && valor >= 0 ? valor : null)
        },
      )
    })
}
