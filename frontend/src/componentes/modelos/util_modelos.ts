// Funções puras compartilhadas pelos componentes de modelos (tamanho legível, percentual, estado).
import type { ModeloProgresso } from '@compartilhado/contratos'

export type EstadoItem = 'instalado' | 'ausente' | 'baixando'

export function tamanho_legivel(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function percentual(p: ModeloProgresso | undefined): number {
  if (!p?.total) return 0
  return Math.max(0, Math.min(100, Math.round(((p.bytes ?? 0) / p.total) * 100)))
}

// O último evento SSE manda; sem evento, vale o estado vindo da API.
export function estado_do_item(p: ModeloProgresso | undefined, estado_api: EstadoItem): EstadoItem {
  const fase = p?.fase
  if (fase === 'baixando' || fase === 'verificando') return 'baixando'
  if (fase === 'concluido') return 'instalado'
  if (fase === 'erro') return 'ausente'
  return estado_api
}

export function fase_texto(p: ModeloProgresso | undefined): string {
  return p?.fase === 'verificando' ? 'Verificando o arquivo' : 'Baixando'
}
