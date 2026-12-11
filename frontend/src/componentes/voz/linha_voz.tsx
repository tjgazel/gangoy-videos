// Linha do modal "Gerenciar vozes": nome (ou campo de renomear), etiquetas, Ouvir, Renomear e Apagar.
import { LoaderCircle, Pencil, Play, Trash2 } from 'lucide-react'
import { etiqueta_faixa, etiqueta_voz, type VozSeletor } from '@/componentes/voz/ordem_vozes'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { UsoVozApi } from '@/api'

const COR_ETIQUETA: Record<ReturnType<typeof etiqueta_voz>, string> = {
  Padrão: 'bg-primary/15 text-primary',
  Design: 'bg-secondary text-secondary-foreground',
  Clonada: 'bg-info/15 text-info',
}
const TEXTO_GENERO: Record<string, string> = { feminino: 'Feminina', masculino: 'Masculina' }

export interface LinhaVozProps {
  voz: VozSeletor
  editando: boolean
  nome_editado: string
  salvando_nome: boolean
  tocando: boolean
  on_nome_editado: (nome: string) => void
  on_salvar_nome: () => void
  on_cancelar_nome: () => void
  on_ouvir: () => void
  on_renomear: () => void
  on_excluir: () => void
  usos?: UsoVozApi[] // apagar-serie · 2.3: onde a voz é usada; com usos, o Apagar fica desabilitado
}

// "Em uso em Contos › Mistérios (narrador); Outra série (personagem Ana)"
export function texto_uso_voz(usos: UsoVozApi[]): string {
  return `Em uso em ${usos.map((u) => `${u.canal ? `${u.canal} › ` : ''}${u.serie} (${u.onde})`).join('; ')}`
}

export function LinhaVoz(p: LinhaVozProps) {
  const { voz } = p
  const faixa = etiqueta_faixa(voz)
  const etiqueta = etiqueta_voz(voz)
  const usos = p.usos ?? []
  const em_uso = usos.length > 0
  return (
    <li className="flex items-center gap-1 py-1.5" data-testid="linha-voz">
      <div className="min-w-0 flex-1">
        {p.editando ? (
          <div className="flex items-center gap-1">
            <Input
              autoFocus value={p.nome_editado} className="h-8" aria-label={`Novo nome de ${voz.nome}`}
              data-testid="campo-renomear-voz" onChange={(e) => p.on_nome_editado(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); p.on_salvar_nome() } }}
            />
            <Button type="button" size="sm" variant="secondary" disabled={p.salvando_nome} data-testid="salvar-renomear-voz" onClick={p.on_salvar_nome}>
              {p.salvando_nome && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              Salvar
            </Button>
            <Button type="button" size="sm" variant="ghost" data-testid="cancelar-renomear-voz" onClick={p.on_cancelar_nome}>Cancelar</Button>
          </div>
        ) : (
          <span className="truncate text-sm">{voz.nome}</span>
        )}
        {em_uso && (
          <p className="text-xs text-muted-foreground" data-testid="aviso-uso-voz">
            {texto_uso_voz(usos)}. Troque a voz nessas séries para poder apagá-la.
          </p>
        )}
        {voz.fonte && (
          <p className="truncate text-xs text-muted-foreground" data-testid="origem-fonte-voz">
            Origem:{' '}
            {voz.link_fonte
              ? <a href={voz.link_fonte} target="_blank" rel="noreferrer" className="underline">{voz.fonte}</a>
              : voz.fonte}
            {voz.licenca ? ` · ${voz.licenca}` : ''}
          </p>
        )}
      </div>
      {voz.idioma && <Badge variant="outline" data-testid="idioma-voz">{voz.idioma.toUpperCase()}</Badge>}
      <Badge variant="ghost" className={cn(COR_ETIQUETA[etiqueta])} data-testid="origem-voz">{etiqueta}</Badge>
      {voz.genero && <Badge variant="outline" data-testid="genero-voz">{TEXTO_GENERO[voz.genero]}</Badge>}
      {faixa && <Badge variant="outline" data-testid="faixa-voz">{faixa}</Badge>}
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Ouvir ${voz.nome}`} data-testid="ouvir-voz-gerenciar" onClick={p.on_ouvir}>
        {p.tocando ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Renomear ${voz.nome}`} data-testid="renomear-voz-gerenciar" onClick={p.on_renomear}>
        <Pencil aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Apagar ${voz.nome}`} data-testid="excluir-voz-gerenciar" disabled={em_uso} title={em_uso ? 'Voz em uso: troque-a nas séries antes de apagar' : undefined} onClick={p.on_excluir}>
        <Trash2 aria-hidden="true" />
      </Button>
    </li>
  )
}
