// formatos · 5.3 · Diálogo "Novo": três caminhos (duplicar um pronto, de referências, do zero).
// "De referências" lista só as referências da Biblioteca com ficha (1 a 3); sem nenhuma, avisa e leva à Biblioteca.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { Formato } from '@compartilhado/contratos/formato'
import type { Referencia } from '@compartilhado/contratos/referencias'
import { listar_referencias } from '@/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CampoEscolha } from './campos_formato'
import { tem_ficha } from './tem_ficha'

type Caminho = 'duplicar' | 'referencias' | 'zero'
const MAX_REFERENCIAS = 3
const CAMINHOS: [Caminho, string, string][] = [
  ['duplicar', 'Duplicar um pronto', 'Parte de um formato pronto e ajusta a cópia.'],
  ['referencias', 'De referências', 'A IA mede e resume de 1 a 3 referências já estudadas.'],
  ['zero', 'Do zero', 'Começa com os valores de Ficção.'],
]

interface Props {
  aberto: boolean
  ao_fechar: () => void
  prontos: Formato[]
  ao_duplicar: (id: string) => void
  ao_gerar: (ids: string[]) => void
  ao_do_zero: () => void
}

function PassoReferencias({ ao_gerar }: { ao_gerar: (ids: string[]) => void }) {
  const [refs, set_refs] = useState<Referencia[] | null>(null)
  const [falhou, set_falhou] = useState(false)
  const [marcadas, set_marcadas] = useState<string[]>([])
  useEffect(() => {
    let vivo = true
    listar_referencias().then((l) => vivo && set_refs(l.filter(tem_ficha))).catch(() => vivo && (set_falhou(true), set_refs([])))
    return () => { vivo = false }
  }, [])
  const alternar = (id: string, marcado: boolean) => set_marcadas((m) => (marcado ? [...m, id] : m.filter((x) => x !== id)))
  return (
    <div className="flex flex-col gap-3">
      {refs === null ? <p className="text-sm text-muted-foreground">Carregando referências…</p> : null}
      {refs && refs.length === 0 ? (
        <p className="rounded-md border p-3 text-sm" data-testid="aviso-sem-ficha">
          {falhou ? 'Não foi possível ler a Biblioteca. ' : 'Nenhuma referência com ficha ainda. '}
          Estude uma referência na{' '}
          <Link to="/descobrir/biblioteca" className="font-medium underline">Biblioteca</Link>
          {' '}para gerar um formato a partir dela.
        </p>
      ) : null}
      {refs && refs.length > 0 ? (
        <>
          <p className="text-sm text-muted-foreground">Escolha de 1 a {MAX_REFERENCIAS} referências com ficha.</p>
          <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
            {refs.map((r) => {
              const marcada = marcadas.includes(r.id)
              return (
                <li key={r.id}>
                  <label className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent">
                    <Checkbox
                      aria-label={r.nome}
                      checked={marcada}
                      disabled={!marcada && marcadas.length >= MAX_REFERENCIAS}
                      onCheckedChange={(v) => alternar(r.id, v === true)}
                    />
                    <span className="min-w-0 truncate">{r.nome}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </>
      ) : null}
      <Button type="button" className="w-fit" disabled={marcadas.length < 1} onClick={() => ao_gerar(marcadas)}>Gerar</Button>
    </div>
  )
}

export function DialogoNovoFormato({ aberto, ao_fechar, prontos, ao_duplicar, ao_gerar, ao_do_zero }: Props) {
  const [caminho, set_caminho] = useState<Caminho | null>(null)
  const [pronto_id, set_pronto_id] = useState('')
  const escolhido = pronto_id || prontos[0]?.id || ''
  return (
    <Dialog open={aberto} onOpenChange={(a) => { if (!a) { set_caminho(null); ao_fechar() } }}>
      <DialogContent data-testid="dialogo-novo-formato">
        <DialogHeader>
          <DialogTitle>Novo formato</DialogTitle>
          <DialogDescription>Escolha como começar.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-3">
          {CAMINHOS.map(([id, rotulo, ajuda]) => (
            <button
              key={id}
              type="button"
              aria-label={rotulo}
              aria-pressed={caminho === id}
              onClick={() => set_caminho(id)}
              className={`flex flex-col items-start gap-1 rounded-md border p-3 text-left text-sm hover:bg-accent ${caminho === id ? 'border-primary bg-accent' : ''}`}
            >
              <span className="font-medium">{rotulo}</span>
              <span className="text-xs text-muted-foreground">{ajuda}</span>
            </button>
          ))}
        </div>
        {caminho === 'duplicar' ? (
          <div className="flex flex-col gap-3">
            <label htmlFor="novo-pronto" className="text-sm font-medium">Formato pronto</label>
            <CampoEscolha id="novo-pronto" valor={escolhido} opcoes={prontos.map((p) => [p.id, p.nome] as const)} desabilitado={false} ao_mudar={set_pronto_id} />
            <Button type="button" className="w-fit" disabled={!escolhido} onClick={() => ao_duplicar(escolhido)}>Criar cópia</Button>
          </div>
        ) : null}
        {caminho === 'referencias' ? <PassoReferencias ao_gerar={ao_gerar} /> : null}
        {caminho === 'zero' ? (
          <Button type="button" className="w-fit" onClick={ao_do_zero}>Começar do zero</Button>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
