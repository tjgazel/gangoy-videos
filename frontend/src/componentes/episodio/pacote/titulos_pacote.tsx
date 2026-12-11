// pacote-publicacao · 6.2 · Escolha do título do episódio: as variações do modelo (uma por botão) e o campo para
// escrever à mão, com o contador (limite 100) e o aviso acima de 70 caracteres.
import { MAX_TITULO } from '@compartilhado/contratos/pacote'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export const LIMITE_AVISO_TITULO = 70

export interface TitulosPacoteProps {
  variacoes: string[]
  titulo: string
  on_mudar: (titulo: string) => void
  desabilitado?: boolean
}

export function TitulosPacote({ variacoes, titulo, on_mudar, desabilitado }: TitulosPacoteProps) {
  const tamanho = titulo.length
  return (
    <div className="grid gap-3" data-testid="titulos-pacote">
      {variacoes.length > 0 && (
        <div role="radiogroup" aria-label="Variações de título" className="grid gap-2">
          {variacoes.map((v, i) => {
            const escolhida = v === titulo
            return (
              <button
                key={`${i}-${v}`} type="button" role="radio" aria-checked={escolhida} disabled={desabilitado}
                data-testid={`titulo-variacao-${i + 1}`} onClick={() => on_mudar(v)}
                className={cn(
                  'rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-accent disabled:opacity-60',
                  escolhida && 'border-primary bg-accent font-medium',
                )}
              >
                {v}
              </button>
            )
          })}
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="pacote-titulo">Título do episódio</Label>
        <Input
          id="pacote-titulo" value={titulo} maxLength={MAX_TITULO} disabled={desabilitado}
          aria-describedby="pacote-titulo-contador" data-testid="pacote-titulo"
          onChange={(e) => on_mudar(e.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs" id="pacote-titulo-contador">
          {tamanho > LIMITE_AVISO_TITULO ? (
            <span className="text-amber-600 dark:text-amber-400" data-testid="titulo-aviso">
              Títulos acima de {LIMITE_AVISO_TITULO} caracteres podem aparecer cortados no YouTube.
            </span>
          ) : <span />}
          <span className="text-muted-foreground" data-testid="titulo-contador">{tamanho}/{MAX_TITULO}</span>
        </div>
      </div>
    </div>
  )
}
