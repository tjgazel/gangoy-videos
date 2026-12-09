// migrar-workspace · D7 · Depois de `reiniciando`, a API cai e volta em alguns segundos:
// consulta /status a cada ~1 s (até 60 s) e recarrega a página quando ela responder.
import { obter_status } from '@/api'

export interface OpcoesAguardarApi {
  intervalo_ms?: number
  limite_ms?: number
  // Injetáveis para teste.
  dormir?: (ms: number) => Promise<void>
  recarregar?: () => void
}

export const MENSAGEM_API_NAO_VOLTOU = 'A API não voltou; reinicie o app.'

// Devolve true quando a API voltou (e a página foi recarregada) e false ao esgotar o tempo.
export async function aguardar_api_e_recarregar(opcoes: OpcoesAguardarApi = {}): Promise<boolean> {
  const intervalo = opcoes.intervalo_ms ?? 1000
  const limite = opcoes.limite_ms ?? 60000
  const dormir = opcoes.dormir ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const recarregar = opcoes.recarregar ?? (() => location.reload())
  let decorrido = 0
  while (decorrido < limite) {
    await dormir(intervalo)
    decorrido += intervalo
    try {
      await obter_status()
      recarregar()
      return true
    } catch {
      /* API ainda fora do ar: tenta de novo */
    }
  }
  return false
}
