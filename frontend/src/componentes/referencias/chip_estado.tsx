// Chip de estado da referência ou do vídeo: texto, ícone e cor (só tokens do tema).
import { Badge } from '@/components/ui/badge'
import { CLASSE_POR_COR } from '@/lib/cores_status'
import { icone_mdi } from '@/lib/icones'
import { cn } from '@/lib/utils'
import { ui_estado } from './formatacao'

interface Props {
  estado: string
  /** Sufixo após o texto (ex.: " 40%"). */
  sufixo?: string
}

export function ChipEstado({ estado, sufixo = '' }: Props) {
  const ui = ui_estado(estado)
  const Icone = icone_mdi(ui.icone)
  return (
    <Badge variant="ghost" data-testid="chip-estado" data-cor={ui.cor} className={cn(CLASSE_POR_COR[ui.cor])}>
      <Icone aria-hidden="true" />
      {ui.texto}
      {sufixo}
    </Badge>
  )
}
