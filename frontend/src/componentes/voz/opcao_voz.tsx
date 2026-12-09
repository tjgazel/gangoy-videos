// Conteúdo de uma opção da lista do SeletorVoz: nome, "em uso"/"usada por", etiquetas, Ouvir e lixeira.
// Os botões não propagam o ponteiro nem o teclado: o item do Radix escolheria a voz ao receber o evento.
import type { MouseEvent, KeyboardEvent, PointerEvent } from 'react'
import { LoaderCircle, Play, Trash2 } from 'lucide-react'
import { etiqueta_faixa, etiqueta_voz, type VozSeletor } from '@/componentes/voz/ordem_vozes'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const COR_ETIQUETA: Record<ReturnType<typeof etiqueta_voz>, string> = {
  Padrão: 'bg-primary/15 text-primary',
  Design: 'bg-secondary text-secondary-foreground',
  Clonada: 'bg-info/15 text-info',
}

export interface OpcaoVozProps {
  voz: VozSeletor
  em_uso: string | null
  usada_por: string | null
  carregando: boolean
  excluir: boolean
  on_ouvir: () => void
  on_excluir: () => void
}

const parar = (e: MouseEvent | PointerEvent | KeyboardEvent) => e.stopPropagation()

export function OpcaoVoz({ voz, em_uso, usada_por, carregando, excluir, on_ouvir, on_excluir }: OpcaoVozProps) {
  const faixa = etiqueta_faixa(voz)
  const etiqueta = etiqueta_voz(voz)
  return (
    <>
      <span className="flex-1 truncate" data-testid="nome-voz">{voz.nome}</span>
      {em_uso ? (
        <span className="text-xs text-muted-foreground" data-testid="em-uso">{em_uso}</span>
      ) : usada_por ? (
        <span className="text-xs text-muted-foreground" data-testid="usada-por">{usada_por}</span>
      ) : null}
      <Badge variant="ghost" className={cn(COR_ETIQUETA[etiqueta])} data-testid="origem-voz">{etiqueta}</Badge>
      {faixa && <Badge variant="outline" data-testid="faixa-voz">{faixa}</Badge>}
      <Button
        type="button" variant="ghost" size="icon-xs" aria-busy={carregando}
        aria-label={`Ouvir ${voz.nome}`} data-testid="previa-opcao"
        onPointerDown={parar} onPointerUp={parar} onKeyDown={parar}
        onClick={(e) => { parar(e); on_ouvir() }}
      >
        {carregando ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
      </Button>
      {excluir && (
        <Button
          type="button" variant="ghost" size="icon-xs"
          aria-label={`Apagar ${voz.nome}`} data-testid="excluir-voz"
          onPointerDown={parar} onPointerUp={parar} onKeyDown={parar}
          onClick={(e) => { parar(e); on_excluir() }}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      )}
    </>
  )
}
