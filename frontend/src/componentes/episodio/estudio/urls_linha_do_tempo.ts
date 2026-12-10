// URLs da mídia da linha do tempo: arquivo relativo à pasta do projeto → URL servida pela API (com token).
import { url_midia } from '@/api'
import type { LinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'

export function urls_da_linha(projeto_id: string, linha: LinhaDoTempo, versao?: number | string | null): Record<string, string> {
  const arquivos = new Set<string>()
  for (const t of linha.trilhas) {
    if (t.tipo === 'narracao') t.itens.forEach((i) => arquivos.add(i.arquivo))
    if (t.tipo === 'cenas') t.itens.forEach((i) => i.visual.tipo !== 'espera' && arquivos.add(i.visual.arquivo))
  }
  return Object.fromEntries([...arquivos].map((a) => [a, url_midia(projeto_id, a, versao)]))
}
