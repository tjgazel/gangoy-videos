// Parecer da IA local: bloco próprio, sempre com o selo "opinião da IA", separado dos números medidos.
import { RefreshCw } from 'lucide-react'
import type { Parecer } from '@compartilhado/contratos/radar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { use_radar } from './use_radar'

const NOME_NIVEL: Record<Parecer['oportunidade'], string> = { alta: 'alta', media: 'média', baixa: 'baixa' }

// Conteúdo do parecer com o selo; reaproveitado pela comparação de temas.
export function BlocoParecer({ parecer }: { parecer: Parecer }) {
  return (
    <div data-testid="parecer" className="grid gap-2 rounded-lg border border-dashed p-3 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">opinião da IA</Badge>
        <Badge>Oportunidade {NOME_NIVEL[parecer.oportunidade]}</Badge>
        <Badge variant="outline">Saturação {NOME_NIVEL[parecer.saturacao]}</Badge>
      </div>
      <p>{parecer.resumo}</p>
      {parecer.riscos.length > 0 && (
        <div>
          <p className="font-medium">Riscos</p>
          <ul className="list-disc pl-5">{parecer.riscos.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      <div>
        <p className="font-medium">Ângulos de conteúdo</p>
        <ul className="list-disc pl-5">{parecer.angulos.map((a) => <li key={a}>{a}</li>)}</ul>
      </div>
    </div>
  )
}

export function ParecerIa({ radar }: { radar: ReturnType<typeof use_radar> }) {
  const busca = radar.detalhe?.buscas[0]?.busca
  const parecer = busca?.parecer ?? null
  return (
    <section aria-label="Parecer da IA" className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">Parecer da IA</h3>
        {busca && (
          <Button type="button" variant="outline" size="sm" disabled={radar.gerando_parecer} onClick={() => void radar.gerar_parecer()}>
            <RefreshCw aria-hidden="true" className={radar.gerando_parecer ? 'animate-spin' : undefined} />
            {radar.gerando_parecer ? 'Gerando parecer…' : 'Refazer parecer'}
          </Button>
        )}
      </div>
      {parecer ? (
        <BlocoParecer parecer={parecer} />
      ) : (
        <p className="text-sm text-muted-foreground">{busca ? 'Esta busca ainda não tem parecer.' : 'Sem parecer: faça a primeira busca.'}</p>
      )}
    </section>
  )
}
