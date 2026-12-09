// Envio de arquivo: input oculto + botão (substitui v-file-input e <input type="file">).
import { useId, useRef, type ChangeEvent } from 'react'
import { Button } from '@/components/ui/button'

export interface CampoArquivoProps {
  aceitar: string
  rotulo: string
  on_escolher: (arquivo: File) => void
  desabilitado?: boolean
  texto_botao?: string
}

export function CampoArquivo({ aceitar, rotulo, on_escolher, desabilitado, texto_botao }: CampoArquivoProps) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  function ao_mudar(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    if (arquivo) on_escolher(arquivo)
    e.target.value = '' // permite escolher o mesmo arquivo de novo
  }
  return (
    <>
      <input ref={ref} id={id} type="file" accept={aceitar} aria-label={rotulo} className="sr-only"
        disabled={desabilitado} onChange={ao_mudar} tabIndex={-1} />
      <Button type="button" variant="outline" disabled={desabilitado} onClick={() => ref.current?.click()}>
        {texto_botao ?? rotulo}
      </Button>
    </>
  )
}
