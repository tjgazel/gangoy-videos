// endurecer-app · 5.6 (D10) · Registro dos PIDs do ComfyUI lançados pela API e seu encerramento.
// Só o que a própria API lançou nesta execução é encerrado; ComfyUI já ativo e Ollama nunca.
// kits-e-motores · 3.2 (D6) · Uma instância por placa: o registro é um mapa porta → PID, e o
// estado de cada instância (porta → ativo/iniciando/erro/parado) fica aqui para a rota das placas.
import { spawn } from 'node:child_process'

export type Encerrador = (pid: number) => Promise<void>

export type EstadoInstancia = 'ativo' | 'iniciando' | 'erro' | 'parado'

export interface EstadoInstanciaComfyUI {
  porta: number
  estado: EstadoInstancia
  erro?: string
}

const pids_por_porta = new Map<number, number>()
const estados_por_porta = new Map<number, EstadoInstanciaComfyUI>()

export function registrar_pid_comfyui(porta: number, pid: number): void {
  pids_por_porta.set(porta, pid)
}

// PIDs lançados pela API, em ordem de porta.
export function pids_registrados(): Array<{ porta: number; pid: number }> {
  return [...pids_por_porta.entries()].sort(([a], [b]) => a - b).map(([porta, pid]) => ({ porta, pid }))
}

export function pid_da_porta(porta: number): number | null {
  return pids_por_porta.get(porta) ?? null
}

export function definir_estado_instancia(porta: number, estado: EstadoInstancia, erro?: string): void {
  estados_por_porta.set(porta, erro === undefined ? { porta, estado } : { porta, estado, erro })
}

// Estado conhecido de cada instância (portas tocadas pelo auto-início ou pelo encerramento), em ordem de porta.
export function estado_instancias(): EstadoInstanciaComfyUI[] {
  return [...estados_por_porta.values()].sort((a, b) => a.porta - b.porta)
}

// Só para testes.
export function limpar_registro_comfyui(): void {
  pids_por_porta.clear()
  estados_por_porta.clear()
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

// Encerra (se a API a lançou) e esquece a instância de uma porta; o estado vira 'parado'.
export async function encerrar_porta_comfyui(porta: number, encerrador: Encerrador = encerrador_real): Promise<void> {
  const pid = pids_por_porta.get(porta)
  if (pid === undefined) return
  pids_por_porta.delete(porta)
  definir_estado_instancia(porta, 'parado')
  try {
    await encerrador(pid)
  } catch {
    /* a parada segue mesmo se o encerramento falhar */
  }
}

// Encerra todas as instâncias lançadas pela API (cada PID uma vez).
export async function encerrar_comfyui(encerrador: Encerrador = encerrador_real): Promise<void> {
  for (const { porta } of pids_registrados()) await encerrar_porta_comfyui(porta, encerrador)
}
