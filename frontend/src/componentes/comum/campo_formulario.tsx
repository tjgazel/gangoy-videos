// Campo com rótulo, ajuda e erro. O filho único recebe `id`, `aria-describedby` e `aria-invalid`
// por cloneElement (o filho precisa aceitar essas props: Input, Textarea, SelectTrigger...).
import { Children, cloneElement, isValidElement, type ReactElement } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export interface CampoFormularioProps {
  rotulo: string
  id: string
  ajuda?: string
  erro?: string
  obrigatorio?: boolean
  className?: string
  children: ReactElement
}

interface PropsLigadas { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean; required?: boolean }

export function CampoFormulario({ rotulo, id, ajuda, erro, obrigatorio, className, children }: CampoFormularioProps) {
  const id_ajuda = ajuda ? `${id}-ajuda` : undefined
  const id_erro = erro ? `${id}-erro` : undefined
  const descrito = [id_ajuda, id_erro].filter(Boolean).join(' ') || undefined
  const filho = Children.only(children)
  const ligado = isValidElement<PropsLigadas>(filho)
    ? cloneElement(filho, {
        id,
        'aria-describedby': descrito,
        'aria-invalid': erro ? true : undefined,
        ...(obrigatorio ? { required: true } : {}),
      })
    : filho
  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label htmlFor={id}>
        {rotulo}
        {obrigatorio && <span aria-hidden="true" className="text-destructive"> *</span>}
      </Label>
      {ligado}
      {ajuda && <p id={id_ajuda} className="text-sm text-muted-foreground">{ajuda}</p>}
      {erro && <p id={id_erro} className="text-sm text-destructive">{erro}</p>}
    </div>
  )
}
