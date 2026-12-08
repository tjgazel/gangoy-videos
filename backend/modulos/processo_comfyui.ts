// endurecer-app · 5.6 (D10) · Registro do PID do ComfyUI lançado pela API e seu encerramento.
// Só o que a própria API lançou nesta execução é encerrado; ComfyUI já ativo e Ollama nunca.
import { spawn } from 'node:child_process'

export type Encerrador = (pid: number) => Promise<void>

const pids_lancados = new Set<number>()

export function registrar_pid_comfyui(pid: number): void {
  pids_lancados.add(pid)
}

// Só para testes.
export function limpar_registro_comfyui(): void {
  pids_lancados.clear()
}

// Windows: `taskkill /T /F` derruba a árvore (o Python do ComfyUI tem filhos). Fora dele, `process.kill`.
// Falha (processo já morto) é ignorada.
export const encerrador_real: Encerrador = (pid) =>
  new Promise<void>((resolve) => {
    if (process.platform !== 'win32') {
      try {
        process.kill(pid)
      } catch {
        /* já encerrado */
      }
      resolve()
      return
    }
    const taskkill = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    taskkill.on('error', () => resolve())
    taskkill.on('exit', () => resolve())
  })

export async function encerrar_comfyui(encerrador: Encerrador = encerrador_real): Promise<void> {
  const pids = [...pids_lancados]
  pids_lancados.clear()
  for (const pid of pids) {
    try {
      await encerrador(pid)
    } catch {
      /* a parada da API segue mesmo se o encerramento falhar */
    }
  }
}
