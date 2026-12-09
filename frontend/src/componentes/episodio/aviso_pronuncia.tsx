// Aviso de pronúncia da cena (vozes-gratis 4.3): "ok" discreto (ícone com tooltip), "revisar" em cor de aviso
// com a semelhança e o trecho divergente, "não verificada" discreto; sem checagem (null) não mostra nada.
// Uso: o card de cena do episódio, abaixo da fala (`<AvisoPronuncia cena={cena} />`).
import { CircleCheck, TriangleAlert } from 'lucide-react'
import type { Cena } from '@/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

export interface AvisoPronunciaProps {
  cena: Cena
}

export function AvisoPronuncia({ cena }: AvisoPronunciaProps) {
  const estado = cena.pronuncia_estado ?? null
  if (!estado) return null
  const s = cena.pronuncia_semelhanca
  const semelhanca = typeof s === 'number' ? `${Math.round(s * 100)}%` : null
  const t = cena.pronuncia_trecho
  const trecho = t ? `"${t.esperado}" → "${t.ouvido}"` : null

  return (
    <div className="mt-2" data-testid="pronuncia-cena" data-estado={estado}>
      {estado === 'ok' ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <CircleCheck className="size-4 text-sucesso" aria-label="Pronúncia ok" role="img" />
            </TooltipTrigger>
            <TooltipContent side="top">Pronúncia ok</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : estado === 'revisar' ? (
        <Alert variant="aviso">
          <TriangleAlert />
          <AlertTitle>Pronúncia a revisar{semelhanca && ` · ${semelhanca}`}</AlertTitle>
          {trecho && <AlertDescription>{trecho}</AlertDescription>}
        </Alert>
      ) : (
        <span className="text-xs text-muted-foreground">Pronúncia não verificada</span>
      )}
    </div>
  )
}
