// Comparação de 2 a 4 temas lado a lado: painel e parecer da última busca de cada um; "sem busca" quando
// o tema ainda não tem busca concluída.
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BlocoParecer } from './parecer_ia'
import { PainelIdiomas } from './painel_nicho'
import type { use_radar } from './use_radar'

export function CompararTemas({ radar }: { radar: ReturnType<typeof use_radar> }) {
  if (!radar.comparacao) return null
  return (
    <section aria-label="Comparação de temas" className="grid gap-3">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Comparação de temas</h3>
        <Button type="button" variant="ghost" size="sm" onClick={radar.fechar_comparacao}>
          <X aria-hidden="true" /> Fechar comparação
        </Button>
      </div>
      <div className="grid gap-3 lg:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
        {radar.comparacao.map((item) => {
          const nome = radar.temas.find((t) => t.id === item.tema_id)?.nome ?? item.tema_id
          return (
            <article key={item.tema_id} data-testid={`comparacao-${item.tema_id}`} className="grid content-start gap-3 rounded-lg border p-3">
              <h4 className="font-medium">{nome}</h4>
              {item.sem_busca ? (
                <p className="text-sm text-muted-foreground">sem busca</p>
              ) : (
                <>
                  <PainelIdiomas painel={item.painel} />
                  {item.parecer ? <BlocoParecer parecer={item.parecer} /> : <p className="text-sm text-muted-foreground">Sem parecer.</p>}
                </>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
