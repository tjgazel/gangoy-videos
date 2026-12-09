// Chip de status: sempre texto + ícone + cor (status desconhecido: o próprio valor, cor neutra).
import {
  mdiAlertCircle,
  mdiCancel,
  mdiCheckCircle,
  mdiCircleOutline,
  mdiHelpCircleOutline,
  mdiLock,
  mdiPauseCircle,
  mdiProgressClock,
  mdiSync,
} from '@mdi/js'
import type { LucideIcon } from 'lucide-react'
import { STATUS_UI } from '@/rotulos'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { CLASSE_POR_COR } from '@/lib/cores_status'
import { icone_mdi } from '@/lib/icones'

// `STATUS_UI` guarda o caminho SVG do mdi; aqui ele vira o ícone lucide equivalente.
const NOME_POR_CAMINHO: Record<string, string> = {
  [mdiAlertCircle]: 'mdi-alert-circle',
  [mdiCancel]: 'mdi-cancel',
  [mdiCheckCircle]: 'mdi-check-circle',
  [mdiCircleOutline]: 'mdi-circle-outline',
  [mdiHelpCircleOutline]: 'mdi-help-circle-outline',
  [mdiLock]: 'mdi-lock',
  [mdiPauseCircle]: 'mdi-pause-circle',
  [mdiProgressClock]: 'mdi-progress-clock',
  [mdiSync]: 'mdi-sync',
}

export function icone_de_caminho_mdi(caminho: string): LucideIcon {
  return icone_mdi(NOME_POR_CAMINHO[caminho] ?? 'mdi-help-circle-outline')
}

export function ChipStatus({ status }: { status: string }) {
  const ui = STATUS_UI[status] ?? { texto: status, cor: 'grey', icone: mdiHelpCircleOutline }
  const Icone = icone_de_caminho_mdi(ui.icone)
  return (
    <Badge
      variant="ghost"
      data-testid="chip-status"
      data-cor={ui.cor}
      className={cn(CLASSE_POR_COR[ui.cor] ?? CLASSE_POR_COR.grey)}
    >
      <Icone aria-hidden="true" />
      {ui.texto}
    </Badge>
  )
}
