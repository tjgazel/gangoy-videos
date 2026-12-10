// Histórico das buscas concluídas do tema aberto: data, fonte, custo real e oportunidade do parecer.
import type { FonteBusca } from '@compartilhado/contratos/radar'
import type { use_radar } from './use_radar'

const NOME_FONTE: Record<FonteBusca, string> = { api: 'API', ytdlp: 'yt-dlp' }

export function HistoricoBuscas({ radar }: { radar: ReturnType<typeof use_radar> }) {
  const buscas = radar.detalhe?.buscas ?? []
  return (
    <section aria-label="Histórico das buscas" className="grid gap-2">
      <h3 className="font-medium">Histórico das buscas</h3>
      {buscas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma busca concluída ainda.</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {buscas.map(({ busca }) => (
            <li key={busca.id} data-testid={`busca-${busca.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2">
              <span className="font-medium">{busca.concluida_em ? new Date(busca.concluida_em).toLocaleDateString('pt-BR') : '—'}</span>
              <span className="text-muted-foreground">{NOME_FONTE[busca.fonte]}</span>
              {busca.custo_real && <span className="text-muted-foreground">{busca.custo_real.buscas} buscas · {busca.custo_real.unidades} unidades</span>}
              {busca.parecer && <span>Oportunidade {busca.parecer.oportunidade === 'media' ? 'média' : busca.parecer.oportunidade}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
