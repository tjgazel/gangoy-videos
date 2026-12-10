// Escolha do visual da série: um card por visual (nome + descrição); os kits que faltam mostram o
// tamanho e "Baixar agora" (instala cada kit), com o progresso real pelo SSE (`progresso_modelos`
// da fila, por id de arquivo; kit com nó termina com o `concluido` do id do kit).
// Usado pelo passo Técnica do wizard "Nova série" e pela aba Configurações da série.
import { useCallback, useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { instalar_kit, listar_kits, listar_visuais, type Visual } from '@/api'
import type { KitComEstado } from '@compartilhado/contratos'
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

// O que um download em curso acompanha: arquivos ainda não instalados e kits com nó a instalar.
interface Acompanhamento {
  arquivos: Array<{ id: string; tamanho_bytes: number }>
  kits_com_no: string[]
}

function acompanhamento(v: Visual, kits: KitComEstado[]): Acompanhamento {
  const ids = new Set(v.kits_faltando.map((k) => k.id))
  const dos_kits = kits.filter((k) => ids.has(k.id))
  const arquivos = new Map<string, number>()
  for (const k of dos_kits) for (const a of k.arquivos) if (a.estado !== 'instalado') arquivos.set(a.id, a.tamanho_bytes)
  return {
    arquivos: [...arquivos].map(([id, tamanho_bytes]) => ({ id, tamanho_bytes })),
    kits_com_no: dos_kits.filter((k) => k.nos.some((n) => n.estado !== 'instalado')).map((k) => k.id),
  }
}

// Soma o progresso dos arquivos que faltam; null enquanto nenhum evento chegou.
function percentual(a: Acompanhamento | undefined, progresso: ProgressoModelos): number | null {
  if (!a || !a.arquivos.some((x) => progresso[x.id])) return null
  let bytes = 0
  let total = 0
  for (const item of a.arquivos) {
    const p = progresso[item.id]
    const t = p?.total ?? item.tamanho_bytes
    total += t
    bytes += p?.fase === 'concluido' ? t : (p?.bytes ?? 0)
  }
  return total > 0 ? Math.max(0, Math.min(100, Math.round((bytes / total) * 100))) : null
}

// 'erro' com a mensagem, 'fim' quando tudo concluiu, null enquanto segue.
function situacao(v: Visual, a: Acompanhamento, progresso: ProgressoModelos): { erro: string } | 'fim' | null {
  const ids = [...a.arquivos.map((x) => x.id), ...v.kits_faltando.map((k) => k.id)]
  const falha = ids.map((id) => progresso[id]).find((p) => p?.fase === 'erro')
  if (falha) return { erro: falha.erro ?? 'Não foi possível baixar.' }
  const arquivos_ok = a.arquivos.every((x) => progresso[x.id]?.fase === 'concluido')
  const nos_ok = a.kits_com_no.every((id) => progresso[id]?.fase === 'concluido')
  const algum_evento = ids.some((id) => progresso[id])
  return arquivos_ok && nos_ok && algum_evento ? 'fim' : null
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
        {v.kits_faltando.length > 0 && (
          <div className="mt-2 text-xs">
            Precisa baixar {tamanho_legivel(v.tamanho_faltando)} ({v.kits_faltando.map((k) => k.nome).join(', ')})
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
  // Visuais em download, com os arquivos e kits acompanhados (vazio até a lista de kits chegar).
  const [baixando, set_baixando] = useState<Record<string, Acompanhamento | null>>({})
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

  function parar(id: string): void {
    set_baixando(({ [id]: _removido, ...resto }) => resto)
  }

  // Ao concluir (ou falhar) o download de um visual, para de acompanhar; no fim, recarrega a lista.
  useEffect(() => {
    for (const v of visuais) {
      const a = baixando[v.id]
      if (!a) continue
      const s = situacao(v, a, progresso)
      if (s === null) continue
      parar(v.id)
      if (s === 'fim') void carregar()
      else set_erros((x) => ({ ...x, [v.id]: s.erro }))
    }
  }, [progresso, visuais, baixando, carregar])

  // Pede cada kit que falta; o download segue em segundo plano e o progresso e o fim chegam pelo SSE.
  async function baixar(v: Visual): Promise<void> {
    set_baixando((x) => ({ ...x, [v.id]: null }))
    set_erros(({ [v.id]: _removido, ...resto }) => resto)
    try {
      const kits = await listar_kits()
      const a = acompanhamento(v, kits)
      const ids = new Set([...a.arquivos.map((x) => x.id), ...v.kits_faltando.map((k) => k.id)])
      useFilaStore.setState((s) => ({
        progresso_modelos: Object.fromEntries(Object.entries(s.progresso_modelos).filter(([id]) => !ids.has(id))),
      }))
      const respostas = []
      for (const k of v.kits_faltando) respostas.push(await instalar_kit(k.id))
      // Já estava tudo instalado (nenhum evento virá): recarrega na hora.
      if (respostas.every((r) => r.estado === 'instalado')) {
        parar(v.id)
        void carregar()
        return
      }
      set_baixando((x) => (v.id in x ? { ...x, [v.id]: a } : x))
    } catch (e) {
      set_erros((x) => ({ ...x, [v.id]: e instanceof Error ? e.message : 'Não foi possível baixar.' }))
      parar(v.id)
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
            baixando={v.id in baixando}
            erro={erros[v.id]}
            percentual={percentual(baixando[v.id] ?? undefined, progresso)}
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
