// Passo Formato do wizard "Nova série": um card por formato (prontos e da biblioteca), com falas, corpo,
// ppm e duração. A escolha é obrigatória (nada vem marcado); o pai guarda o formato inteiro, porque a
// duração dele alimenta a estimativa de episódios do passo Ideia. O link leva à tela Formatos.
import { useEffect } from 'react'
import { Link } from 'react-router'
import type { Formato } from '@compartilhado/contratos/formato'
import { listar_formatos } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { buttonVariants } from '@/components/ui/button'
import { use_carregar } from '@/hooks/use_carregar'
import { cn } from '@/lib/utils'

export interface PassoFormatoProps {
  /** Id do formato escolhido; null enquanto o usuário não escolheu. */
  valor: string | null
  on_change: (formato: Formato) => void
  on_valido: (valido: boolean) => void
}

export function PassoFormato({ valor, on_change, on_valido }: PassoFormatoProps) {
  const carga = use_carregar(() => listar_formatos(), [])
  const formatos = carga.dados ?? []
  const valido = valor !== null && formatos.some((f) => f.id === valor)

  useEffect(() => {
    on_valido(valido)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valido])

  return (
    <div className="grid gap-4" data-testid="passo-formato">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Escolha o formato da série: ele define falas, corpo do episódio, ritmo e duração.</p>
        <Link to="/formatos" data-testid="link-gerenciar-formatos" className={buttonVariants({ variant: 'ghost' })}>
          Gerenciar formatos
        </Link>
      </div>
      {carga.erro != null && (
        <AlertaErro erro={carga.erro instanceof Error ? carga.erro.message : 'Erro ao listar os formatos.'} testid="formatos-erro" className="w-auto" />
      )}
      {carga.carregando && <p className="text-sm text-muted-foreground">Carregando formatos…</p>}
      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Formatos">
        {formatos.map((f) => (
          <button
            key={f.id}
            type="button"
            data-testid={`card-formato-${f.id}`}
            aria-pressed={valor === f.id}
            onClick={() => on_change(f)}
            className={cn(
              'flex flex-col items-start gap-1 rounded-lg border p-4 text-left transition-colors hover:bg-accent',
              valor === f.id && 'border-primary bg-accent ring-1 ring-primary',
            )}
          >
            <span className="font-medium">{f.nome}</span>
            <span className="text-xs text-muted-foreground">
              {f.dados.falas === 'dialogo' ? 'diálogo' : 'só narrador'} · {f.dados.corpo.tipo} · {f.dados.forma.ppm} ppm · {f.dados.forma.duracao_min} min
            </span>
            {f.descricao && <span className="text-sm text-muted-foreground">{f.descricao}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
