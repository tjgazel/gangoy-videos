// Dialog "Escolher na biblioteca" da aba Referências do canal: checkbox por referência (já vinculadas
// marcadas). "Salvar" troca o vínculo inteiro (PUT /api/canais/:id/referencias, via `useCanaisStore.vincular`).
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AlertCircle, Compass, Loader2 } from 'lucide-react'
import { listar_referencias, type CanalDetalhado, type Referencia } from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ui_estado } from '@/componentes/referencias/formatacao'
import { nome_idioma } from '@/lib/idiomas'
import { useCanaisStore } from '@/stores/canais'

interface Props {
  canal: CanalDetalhado
  aberto: boolean
  on_abrir_mudou: (aberto: boolean) => void
}

export function DialogoBiblioteca({ canal, aberto, on_abrir_mudou }: Props) {
  const vincular = useCanaisStore((s) => s.vincular)
  const [biblioteca, set_biblioteca] = useState<Referencia[]>([])
  const [carregando, set_carregando] = useState(false)
  const [salvando, set_salvando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)
  const [marcadas, set_marcadas] = useState<Set<string>>(new Set())

  // A cada abertura: marca as já vinculadas e recarrega a biblioteca.
  useEffect(() => {
    if (!aberto) return
    let ativo = true
    set_erro(null)
    set_marcadas(new Set(canal.referencias.map((r) => r.id)))
    set_carregando(true)
    listar_referencias()
      .then((r) => ativo && set_biblioteca(r))
      .catch((e: unknown) => ativo && set_erro(e instanceof Error ? e.message : 'Erro ao carregar as referências.'))
      .finally(() => ativo && set_carregando(false))
    return () => {
      ativo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto])

  function alternar(id: string, marcada: boolean): void {
    set_marcadas((antes) => {
      const novo = new Set(antes)
      if (marcada) novo.add(id)
      else novo.delete(id)
      return novo
    })
  }

  async function salvar(): Promise<void> {
    set_salvando(true)
    set_erro(null)
    try {
      await vincular(canal.id, [...marcadas])
      on_abrir_mudou(false)
    } catch (e) {
      set_erro(e instanceof Error ? e.message : 'Erro ao vincular as referências.')
    } finally {
      set_salvando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={on_abrir_mudou}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Escolher na biblioteca</DialogTitle>
          <DialogDescription>Marque as referências estudadas que inspiram este canal.</DialogDescription>
        </DialogHeader>

        {carregando ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground" aria-busy="true">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Carregando referências…
          </div>
        ) : biblioteca.length === 0 && !erro ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <Compass className="size-7 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">A biblioteca ainda está vazia. Estude um canal ou vídeo primeiro.</p>
            <Link to="/descobrir" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Ir para Descobrir
            </Link>
          </div>
        ) : (
          <ul className="grid max-h-80 gap-1 overflow-y-auto" aria-label="Referências da biblioteca">
            {biblioteca.map((r) => (
              <li key={r.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-muted">
                  <Checkbox
                    data-testid={`escolher-${r.id}`}
                    checked={marcadas.has(r.id)}
                    onCheckedChange={(v) => alternar(r.id, v === true)}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{r.nome}</span>
                    <span className="text-xs text-muted-foreground">{nome_idioma(r.idioma)}</span>
                  </span>
                  <Badge variant={r.estado === 'erro' ? 'destructive' : 'secondary'}>{ui_estado(r.estado).texto}</Badge>
                </label>
              </li>
            ))}
          </ul>
        )}

        {erro && (
          <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            {erro}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => on_abrir_mudou(false)}>
            Cancelar
          </Button>
          <Button disabled={salvando || carregando} onClick={() => void salvar()}>
            {salvando && <Loader2 className="animate-spin" aria-hidden="true" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
