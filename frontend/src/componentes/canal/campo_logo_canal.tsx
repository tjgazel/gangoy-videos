// Campo de logo do canal: miniatura (ou iniciais), botão de envio e erro. O envio é feito pelo pai.
import { Label } from '@/components/ui/label'
import { iniciais } from '@/componentes/comum/avatar_canal'
import { CampoArquivo } from '@/componentes/comum/campo_arquivo'

const TIPOS_LOGO = 'image/png,image/jpeg,image/webp'

export interface CampoLogoCanalProps {
  logo: string | null
  nome: string
  cor: string
  enviando: boolean
  erro: string | null
  on_escolher: (arquivo: File) => void
}

export function CampoLogoCanal(p: CampoLogoCanalProps) {
  return (
    <div className="grid gap-2">
      <Label>Logo</Label>
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md ring-1 ring-border">
          {p.logo ? (
            <img data-testid="previa-logo" src={p.logo} alt="Logo atual" className="size-full object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-xs font-semibold text-white" style={{ backgroundColor: p.cor }}>
              {iniciais(p.nome)}
            </span>
          )}
        </div>
        <CampoArquivo
          aceitar={TIPOS_LOGO}
          rotulo="Enviar logo"
          texto_botao={p.enviando ? 'Enviando…' : 'Enviar logo'}
          desabilitado={p.enviando}
          on_escolher={(a) => p.on_escolher(a)}
        />
      </div>
      <p className="text-xs text-muted-foreground">PNG, JPEG ou WebP, até 2 MB.</p>
      {p.erro && (
        <p data-testid="erro-logo" role="alert" className="text-xs text-destructive">
          {p.erro}
        </p>
      )}
    </div>
  )
}
