// Aba Referências do canal: lista das referências estudadas que inspiram o formato do canal e o
// diálogo "Escolher na biblioteca". O canal vem do store (`atual`, aberto pelo layout); se ainda não
// for o da rota, a aba o abre pelo `id` da URL.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowUpRight, Library } from 'lucide-react'
import { EstadoVazio } from '@/componentes/comum/estado_vazio'
import { DialogoBiblioteca } from '@/componentes/canal/dialogo_biblioteca'
import { ui_estado } from '@/componentes/referencias/formatacao'
import { nome_idioma } from '@/lib/idiomas'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { useCanaisStore } from '@/stores/canais'

export default function ReferenciasCanal() {
  const id = String(useParams().id)
  const atual = useCanaisStore((s) => s.atual)
  const abrir = useCanaisStore((s) => s.abrir)
  const [aberto, set_aberto] = useState(false)
  const canal = atual?.id === id ? atual : null

  useEffect(() => {
    if (useCanaisStore.getState().atual?.id !== id) void abrir(id)
  }, [id, abrir])

  const vinculadas = canal?.referencias ?? []

  return (
    <div data-testid="aba-referencias" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-lg font-semibold">Referências do canal</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Canais e vídeos estudados que inspiram o formato deste canal: ritmo, estrutura, tom e visual.
          </p>
        </div>
        {vinculadas.length > 0 && (
          <Button variant="outline" onClick={() => set_aberto(true)}>
            <Library aria-hidden="true" />
            Escolher na biblioteca
          </Button>
        )}
      </div>

      {canal && vinculadas.length === 0 && (
        <EstadoVazio
          icone={Library} titulo="Nenhuma referência vinculada" className="py-14"
          texto="Vincule referências estudadas para inspirar o formato do canal. Elas mostram o que funciona nos canais que você admira."
        >
          <Button onClick={() => set_aberto(true)}>
            <Library aria-hidden="true" />
            Escolher na biblioteca
          </Button>
        </EstadoVazio>
      )}

      {vinculadas.length > 0 && (
        <ul className="grid gap-2" aria-label="Referências vinculadas">
          {vinculadas.map((r) => (
            <li
              key={r.id}
              data-testid={`vinculada-${r.id}`}
              className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 text-card-foreground"
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{r.nome}</span>
                <span className="text-sm text-muted-foreground">{nome_idioma(r.idioma)}</span>
              </div>
              <Badge variant={r.estado === 'erro' ? 'destructive' : 'secondary'}>{ui_estado(r.estado).texto}</Badge>
              <Link
                to="/descobrir"
                aria-label={`Abrir ${r.nome} em Descobrir`}
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              >
                Ver em Descobrir
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {canal && <DialogoBiblioteca canal={canal} aberto={aberto} on_abrir_mudou={set_aberto} />}
    </div>
  )
}
