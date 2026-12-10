// Modal "Como conseguir as credenciais" do YouTube (descobrir-canais · configuracao-provedores):
// quatro etapas no Google Cloud. Links `https://` em `target="_blank"` (o Electron abre no navegador externo).
import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface ModalCredenciaisYoutubeProps {
  open: boolean
  on_open_change: (open: boolean) => void
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline">
      {children}
    </a>
  )
}

export function ModalCredenciaisYoutube({ open, on_open_change }: ModalCredenciaisYoutubeProps) {
  const etapas: { titulo: string; corpo: ReactNode }[] = [
    {
      titulo: 'Crie um projeto no Google Cloud',
      corpo: (
        <>
          Abra o <Link href="https://console.cloud.google.com/projectcreate">Google Cloud Console</Link> e crie um projeto (ou escolha um existente).
        </>
      ),
    },
    {
      titulo: 'Ative a YouTube Data API v3',
      corpo: (
        <>
          Em <Link href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">Biblioteca de APIs</Link>, ative a YouTube Data API v3 no projeto.
        </>
      ),
    },
    {
      titulo: 'Crie a API key',
      corpo: (
        <>
          Em <Link href="https://console.cloud.google.com/apis/credentials">Credenciais</Link>, crie uma chave de API e restrinja-a à YouTube Data API v3. Ela serve só para
          a leitura de dados públicos do radar de nichos; cole-a no campo "API key".
        </>
      ),
    },
    {
      titulo: 'Crie o cliente OAuth',
      corpo: (
        <>
          Nas mesmas <Link href="https://console.cloud.google.com/apis/credentials">Credenciais</Link>, crie um ID de cliente OAuth do tipo "App para computador". Ele serve
          para publicar vídeos no seu canal; cole o Client ID e o Client Secret nos campos do OAuth.
        </>
      ),
    },
  ]
  return (
    <Dialog open={open} onOpenChange={on_open_change}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Como conseguir as credenciais</DialogTitle>
          <DialogDescription>São duas credenciais diferentes, criadas no mesmo projeto do Google Cloud.</DialogDescription>
        </DialogHeader>
        <ol className="grid gap-3 text-sm">
          {etapas.map((e, i) => (
            <li key={e.titulo} data-testid="etapa-credenciais">
              <strong>{i + 1}. {e.titulo}</strong>
              <p className="text-muted-foreground">{e.corpo}</p>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  )
}
