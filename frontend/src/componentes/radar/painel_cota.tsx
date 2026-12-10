// Custo estimado da busca, saldo de cota do dia e os botões "Buscar" (API) e "Buscar sem a API" (yt-dlp).
// Sem chave, ou com saldo menor que o custo, só a busca sem a API fica disponível.
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { use_radar } from '@/componentes/radar/use_radar'

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function PainelCota({ radar }: { radar: ReturnType<typeof use_radar> }) {
  const { custo, tem_chave, buscando, gerando_termos } = radar
  if (!custo) return null
  const { cota } = custo
  const saldo_basta = !cota.esgotada && cota.buscas.saldo >= custo.custo.buscas && cota.unidades.saldo >= custo.custo.unidades
  const pode_api = tem_chave !== false && saldo_basta
  const ocupado = buscando || gerando_termos
  const zera = new Date(cota.zera_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  return (
    <section aria-label="Custo de cota" data-testid="painel-cota" className="grid gap-2 rounded-lg border p-3">
      <p className="text-sm">
        Esta busca custa {plural(custo.custo.buscas, 'busca', 'buscas')} e até {custo.custo.unidades} unidades.
      </p>
      <p className="text-sm text-muted-foreground">
        Hoje: saldo de {plural(cota.buscas.saldo, 'busca', 'buscas')} e {cota.unidades.saldo} unidades. A cota zera às {zera}.
      </p>
      {tem_chave !== false && !saldo_basta && (
        <p className="text-sm text-destructive">Saldo insuficiente para buscar pela API agora.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {tem_chave !== false && (
          <Button type="button" disabled={!pode_api || ocupado} onClick={() => void radar.buscar()}>
            <Search aria-hidden="true" />
            Buscar
          </Button>
        )}
        {!pode_api && (
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => void radar.buscar('ytdlp')}>
            Buscar sem a API
          </Button>
        )}
      </div>
    </section>
  )
}
