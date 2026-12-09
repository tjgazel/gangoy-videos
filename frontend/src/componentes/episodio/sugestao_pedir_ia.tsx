// Subcomponente do DialogoPedirIa: "Antes" e "Depois" da sugestão (fala em um bloco; imagem em português
// e em inglês lado a lado) e a caixa opcional de corrigir a ficha do personagem.
import type { SugestaoCena } from '@/api'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

export interface SugestaoPedirIaProps {
  sugestao: SugestaoCena
  antes: string
  depois: string
  antes_pt: string
  depois_pt: string
  corrigir_ficha: boolean
  on_corrigir_ficha: (valor: boolean) => void
}

function Par({ rotulo, texto, forte, testid }: { rotulo: string; texto: string; forte?: boolean; testid: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{rotulo}</div>
      <p className={forte ? 'mb-3 font-medium' : 'mb-3'} data-testid={testid}>{texto}</p>
    </div>
  )
}

export function SugestaoPedirIa(p: SugestaoPedirIaProps) {
  const { sugestao: s } = p
  return (
    <div data-testid="sugestao-pedir-ia">
      {s.alvo === 'imagem' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Par rotulo="Antes · Português" texto={p.antes_pt || '(sem texto em português)'} testid="texto-antes-pt" />
            <Par rotulo="Depois · Português" texto={p.depois_pt || '(sem texto em português)'} forte testid="texto-depois-pt" />
          </div>
          <div>
            <Par rotulo="Antes · Inglês (vai para a IA)" texto={p.antes} testid="texto-antes" />
            <Par rotulo="Depois · Inglês (vai para a IA)" texto={p.depois} forte testid="texto-depois" />
          </div>
        </div>
      ) : (
        <>
          <Par rotulo="Antes" texto={p.antes} testid="texto-antes" />
          <Par rotulo="Depois" texto={p.depois} forte testid="texto-depois" />
        </>
      )}
      {s.ficha && (
        <div>
          <div className="text-xs text-muted-foreground">Ficha nova de {s.ficha.nome}</div>
          <p className="mb-2" data-testid="ficha-nova">{s.ficha.descricao_visual}</p>
          <div className="flex items-center gap-2">
            <Checkbox
              id="corrigir-ficha"
              data-testid="caixa-ficha"
              checked={p.corrigir_ficha}
              onCheckedChange={(v) => p.on_corrigir_ficha(v === true)}
            />
            <Label htmlFor="corrigir-ficha">Corrigir também a ficha de {s.ficha.nome}</Label>
          </div>
        </div>
      )}
    </div>
  )
}
