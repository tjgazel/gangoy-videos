// Cadastro de referência: link do canal/vídeo ou arquivo de vídeo, com progresso do envio.
import { useState } from 'react'
import { Loader2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { CampoArquivo } from '@/componentes/comum/campo_arquivo'

interface Props {
  adicionando: boolean
  enviando: boolean
  progresso_envio: number
  /** Devolve true quando cadastrou (o campo é limpo). */
  on_adicionar: (url: string) => Promise<boolean>
  on_enviar_arquivo: (arquivo: File) => void
}

export function FormularioAdicionar({ adicionando, enviando, progresso_envio, on_adicionar, on_enviar_arquivo }: Props) {
  const [link, set_link] = useState('')

  async function adicionar() {
    const url = link.trim()
    if (!url || adicionando) return
    if (await on_adicionar(url)) set_link('')
  }

  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-72 grow space-y-1.5">
          <Label htmlFor="link-referencia">Link do canal ou vídeo do YouTube</Label>
          <Input
            id="link-referencia"
            value={link}
            data-testid="campo-link-referencia"
            onChange={(e) => set_link(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void adicionar() }}
          />
        </div>
        <Button type="button" disabled={!link.trim() || adicionando} data-testid="btn-adicionar-referencia" onClick={() => void adicionar()}>
          {adicionando && <Loader2 className="animate-spin" aria-hidden="true" />}
          Adicionar
        </Button>
        <span data-testid="btn-enviar-arquivo-referencia" className="inline-flex items-center gap-2">
          <Upload className="size-4 text-muted-foreground" aria-hidden="true" />
          <CampoArquivo
            aceitar=".mp4,.mkv,.webm,.mov"
            rotulo="Arquivo de vídeo da referência"
            texto_botao="Enviar arquivo de vídeo"
            desabilitado={enviando}
            on_escolher={on_enviar_arquivo}
          />
        </span>
      </div>
      {enviando && <Progress value={progresso_envio} className="mt-3" aria-label="Progresso do envio" />}
    </div>
  )
}
