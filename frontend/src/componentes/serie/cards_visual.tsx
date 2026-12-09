// Escolha do visual da série: um card por visual (nome + descrição); o que falta baixar mostra o
// tamanho e "Baixar agora", com o progresso real pelo SSE (`progresso_modelos` da fila).
// Usado pelo passo Técnica do wizard "Nova série" e pela aba Configurações da série.
import { useCallback, useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { instalar_modelo, instalar_pacote_movimento, listar_visuais, type Visual } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useFilaStore } from '@/stores/fila'
import { cn } from '@/lib/utils'

export interface CardsVisualProps {
  /** Id do visual escolhido; null ou 'personalizado' não destaca nenhum card e mostra o aviso. */
  valor: string | null
  /** Chamado com o id do visual ao clicar no card (o pai grava no projeto). */
  on_escolher: (id: string) => void
  className?: string
}

type ProgressoModelos = ReturnType<typeof useFilaStore.getState>['progresso_modelos']

// Soma o progresso dos itens que faltam no visual; null enquanto nenhum evento chegou.
function percentual(v: Visual, progresso: ProgressoModelos): number | null {
  let bytes = 0
  let total = 0
  for (const item of v.faltando) {
    const p = progresso[item.id]
    if (!p) continue
    total += p.total ?? item.tamanho_bytes
    bytes += p.fase === 'concluido' ? (p.total ?? item.tamanho_bytes) : (p.bytes ?? 0)
  }
  return total > 0 ? Math.max(0, Math.min(100, Math.round((bytes / total) * 100))) : null
}

function tamanho_legivel(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`
}

interface CardProps {
  visual: Visual
  escolhido: boolean
  baixando: boolean
  erro?: string
  percentual: number | null
  on_escolher: () => void
  on_baixar: () => void
}

function CardDoVisual({ visual: v, escolhido, baixando, erro, percentual: pct, on_escolher, on_baixar }: CardProps) {
  return (
    <Card
      role="button"
      tabIndex={0}
      data-testid={`card-visual-${v.id}`}
      aria-pressed={escolhido}
      onClick={on_escolher}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          on_escolher()
        }
      }}
      className={cn('h-full cursor-pointer gap-2 py-4', escolhido ? 'border-2 border-primary bg-primary/10' : 'hover:bg-accent/50')}
    >
      <CardHeader className="px-4">
        <CardTitle className="flex items-center justify-between text-base">
          <span>{v.nome}</span>
          {escolhido && <CircleCheck className="size-5 text-primary" aria-hidden="true" />}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 text-sm">
        <div>{v.descricao}</div>
        {v.faltando.length > 0 && (
          <div className="mt-2 text-xs">
            Precisa baixar {tamanho_legivel(v.tamanho_faltando)}
            {baixando ? (
              <div className="mt-1 grid gap-1" data-testid={`progresso-visual-${v.id}`}>
                <Progress value={pct ?? undefined} aria-label={`Baixando ${v.nome}`} />
                {pct !== null && <span>Baixando {pct}%</span>}
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-2 mt-1"
                onClick={(e) => {
                  e.stopPropagation()
                  on_baixar()
                }}
              >
                Baixar agora
              </Button>
            )}
          </div>
        )}
        {erro && <div className="mt-1 text-xs text-destructive">{erro}</div>}
      </CardContent>
    </Card>
  )
}

export function CardsVisual({ valor, on_escolher, className }: CardsVisualProps) {
  const [visuais, set_visuais] = useState<Visual[]>([])
  const [baixando, set_baixando] = useState<Record<string, boolean>>({})
  const [erros, set_erros] = useState<Record<string, string>>({})
  const progresso = useFilaStore((s) => s.progresso_modelos)

  const carregar = useCallback(async (): Promise<void> => {
    try {
      set_visuais(await listar_visuais())
    } catch (e) {
      set_erros((x) => ({ ...x, lista: e instanceof Error ? e.message : 'Não foi possível carregar os visuais.' }))
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  // Ao concluir (ou falhar) todos os itens do visual em download, recarrega a lista.
  useEffect(() => {
    for (const v of visuais) {
      if (!baixando[v.id]) continue
      const fases = v.faltando.map((i) => progresso[i.id]?.fase)
      const falha = v.faltando.find((i) => progresso[i.id]?.fase === 'erro')
      if (falha) {
        set_erros((x) => ({ ...x, [v.id]: progresso[falha.id]?.erro ?? 'Não foi possível baixar.' }))
        set_baixando((x) => ({ ...x, [v.id]: false }))
      } else if (fases.length > 0 && fases.every((f) => f === 'concluido')) {
        set_baixando((x) => ({ ...x, [v.id]: false }))
        void carregar()
      }
    }
  }, [progresso, visuais, baixando, carregar])

  // Itens do checkpoint/LoRA são modelos do catálogo; os demais são arquivos do pacote de movimento.
  // O download segue em segundo plano: o progresso e o fim chegam pelo SSE (efeito acima).
  async function baixar(v: Visual): Promise<void> {
    set_baixando((x) => ({ ...x, [v.id]: true }))
    set_erros((x) => {
      const { [v.id]: _removido, ...resto } = x
      return resto
    })
    const ids = new Set(v.faltando.map((i) => i.id))
    useFilaStore.setState((s) => ({
      progresso_modelos: Object.fromEntries(Object.entries(s.progresso_modelos).filter(([id]) => !ids.has(id))),
    }))
    try {
      let pacote = false
      for (const item of v.faltando) {
        if (item.id === v.checkpoint || item.id === v.lora) await instalar_modelo(item.id)
        else pacote = true
      }
      if (pacote && v.modelo_movimento) await instalar_pacote_movimento(v.modelo_movimento)
    } catch (e) {
      set_erros((x) => ({ ...x, [v.id]: e instanceof Error ? e.message : 'Não foi possível baixar.' }))
      set_baixando((x) => ({ ...x, [v.id]: false }))
    }
  }

  return (
    <div className={className}>
      <div className="grid gap-4 md:grid-cols-2">
        {visuais.map((v) => (
          <CardDoVisual
            key={v.id}
            visual={v}
            escolhido={v.id === valor}
            baixando={!!baixando[v.id]}
            erro={erros[v.id]}
            percentual={percentual(v, progresso)}
            on_escolher={() => on_escolher(v.id)}
            on_baixar={() => void baixar(v)}
          />
        ))}
      </div>
      {erros.lista && <div className="mt-2 text-xs text-destructive">{erros.lista}</div>}
      {(!valor || valor === 'personalizado') && (
        <div className="mt-2 text-xs text-muted-foreground">Visual personalizado (ajustado em Avançado)</div>
      )}
    </div>
  )
}
