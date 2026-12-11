// Narrador de uma ficha (gênero, idade, altura, ritmo, tom e sotaque). Ficha antiga: "Narrador não medido".
import type { PerfilNarrador, PerfilNarradorCanal } from '@compartilhado/contratos/narrador'
import { linhas_narrador } from './formatacao'

export function NarradorFicha({ narrador }: { narrador?: PerfilNarrador | PerfilNarradorCanal | null }) {
  if (!narrador) return <div className="text-sm text-muted-foreground" data-testid="narrador-ficha">Narrador não medido</div>
  return (
    <div data-testid="narrador-ficha">
      <div className="mb-1 text-sm font-medium">Narrador</div>
      <dl className="text-sm">
        {linhas_narrador(narrador).map((l) => (
          <div key={l.rotulo}><strong>{l.rotulo}:</strong> {l.valor}</div>
        ))}
      </dl>
    </div>
  )
}
