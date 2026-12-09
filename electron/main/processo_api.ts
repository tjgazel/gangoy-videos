// endurecer-app · 5.3 · Subir e parar a API pelo main (D9, D10).
// Sem importar `electron`: testável em node. O main injeta `utilityProcess.fork` em `fork`.

// O que o main usa do `UtilityProcess` do Electron.
export interface FilhoApi {
  postMessage(mensagem: unknown): void
  kill(): boolean
  // Assinatura genérica de EventEmitter: eventos usados são 'message' (mensagem) e 'exit' (código).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on(evento: string, ouvinte: (...args: any[]) => void): unknown
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  off(evento: string, ouvinte: (...args: any[]) => void): unknown
}

export interface OpcoesForkApi {
  env: Record<string, string | undefined>
  cwd: string
  stdio: 'inherit'
  serviceName: string
}

export type ForkApi = (caminho: string, args: string[], opcoes: OpcoesForkApi) => FilhoApi

export interface OpcoesSubirApi {
  fork: ForkApi
  caminho: string
  env: Record<string, string | undefined>
  cwd: string
  timeout_ms?: number
  // migrar-workspace · 4.1 (D7): chamado com o novo filho depois de um reinício pelo código 75.
  ao_reiniciar?: (filho: FilhoApi) => void
  // Relógio injetável (ms), para a proteção contra laço de reinício.
  agora?: () => number
  // Uso interno: instante do último reinício, repassado entre as chamadas recursivas.
  ultimo_reinicio_ms?: number
}

// Código de saída com que a API pede para ser reiniciada (troca de workspace).
export const CODIGO_REINICIO_API = 75
export const INTERVALO_MIN_REINICIO_MS = 2000

// Reinicia só com o código 75 e no máximo uma vez a cada 2 s.
export function deve_reiniciar(codigo: number, ultimo_reinicio_ms: number | undefined, agora_ms: number): boolean {
  if (codigo !== CODIGO_REINICIO_API) return false
  return ultimo_reinicio_ms === undefined || agora_ms - ultimo_reinicio_ms >= INTERVALO_MIN_REINICIO_MS
}

type MensagemApi = { tipo?: unknown; mensagem?: unknown }

// Resolve com o filho quando a API avisa `pronta`; rejeita em `erro`, saída precoce ou timeout.
export function subir_api(opcoes: OpcoesSubirApi): Promise<FilhoApi> {
  const { fork, caminho, env, cwd, timeout_ms = 20000, ao_reiniciar, ultimo_reinicio_ms } = opcoes
  const agora = opcoes.agora ?? Date.now
  const filho = fork(caminho, [], { env, cwd, stdio: 'inherit', serviceName: 'Gangoy Vídeos API' })
  return new Promise<FilhoApi>((resolver, rejeitar) => {
    const limpar = () => {
      clearTimeout(timer)
      filho.off('message', ao_mensagem)
      filho.off('exit', ao_sair)
    }
    const ao_mensagem = (m: unknown) => {
      const msg = (typeof m === 'object' && m !== null ? m : {}) as MensagemApi
      if (msg.tipo === 'pronta') {
        limpar()
        supervisionar()
        resolver(filho)
      } else if (msg.tipo === 'erro') {
        limpar()
        const texto = typeof msg.mensagem === 'string' && msg.mensagem ? msg.mensagem : 'Falha desconhecida.'
        rejeitar(new Error(texto))
      }
    }
    const ao_sair = (codigo: number) => {
      limpar()
      rejeitar(new Error(`A API encerrou antes de ficar pronta (código ${codigo}).`))
    }
    // Depois de pronta, a saída com 75 sobe a API de novo com o mesmo env/cwd.
    const supervisionar = () => {
      const ao_sair_pronta = (codigo: number) => {
        filho.off('exit', ao_sair_pronta)
        const t = agora()
        if (codigo === CODIGO_REINICIO_API && !deve_reiniciar(codigo, ultimo_reinicio_ms, t)) {
          console.error('[api] saiu com 75 de novo em menos de 2 s; não reinicia.')
          return
        }
        if (!deve_reiniciar(codigo, ultimo_reinicio_ms, t)) return
        subir_api({ ...opcoes, ultimo_reinicio_ms: t }).then(
          (novo) => ao_reiniciar?.(novo),
          (erro) => console.error('[api] falha ao reiniciar:', erro),
        )
      }
      filho.on('exit', ao_sair_pronta)
    }
    const timer = setTimeout(() => {
      limpar()
      filho.kill()
      rejeitar(new Error(`A API não respondeu em ${Math.round(timeout_ms / 1000)} s.`))
    }, timeout_ms)
    filho.on('message', ao_mensagem)
    filho.on('exit', ao_sair)
  })
}

// Pede a parada, espera o `exit` até `espera_ms` e, no estouro, encerra à força com `kill()`.
export function parar_api(filho: FilhoApi, { espera_ms = 10000 }: { espera_ms?: number } = {}): Promise<void> {
  return new Promise<void>((resolver) => {
    const ao_sair = () => {
      clearTimeout(timer)
      resolver()
    }
    const timer = setTimeout(() => {
      filho.off('exit', ao_sair)
      filho.kill()
      resolver()
    }, espera_ms)
    filho.on('exit', ao_sair)
    filho.postMessage({ tipo: 'parar' })
  })
}
