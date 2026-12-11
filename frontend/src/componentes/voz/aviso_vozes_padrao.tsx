// vozes-padrao · 4.5 · Aviso "há vozes padrão novas" (vozes-ampliadas · 4.3: pt e en); Fechar marca como visto.
import { Info } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

export function AvisoVozesPadrao({ on_fechar }: { on_fechar: () => void }) {
  return (
    <Alert variant="info" className="max-w-lg" data-testid="aviso-vozes-padrao">
      <Info aria-hidden="true" />
      <AlertDescription>
        <div className="flex items-center gap-2">
          <span className="flex-1">Há vozes padrão novas prontas para usar, em português e em inglês.</span>
          <Button type="button" variant="ghost" size="sm" aria-label="Fechar o aviso" data-testid="fechar-aviso-vozes-padrao" onClick={on_fechar}>
            Fechar
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  )
}
