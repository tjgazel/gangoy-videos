// Aviso do 409 `prompt_sem_ingles` (4.6): o render não vai ao ComfyUI sem o prompt em inglês.
// "Completar as traduções" enfileira o job `traducao:<projeto>`; ao terminar (concluído ou erro), recarrega
// o projeto e chama `on_concluido` para a tela limpar o erro.
// Uso: cabeçalho do episódio/card de cena, quando a API devolve `prompt_sem_ingles`.
import { Loader2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { completar_traducoes } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export interface AvisoSemInglesProps {
  projeto_id: string
  /** Mensagem do 409; sem ela, usa o texto padrão. */
  mensagem?: string
  on_concluido: () => void
}

export function AvisoSemIngles({ projeto_id, mensagem, on_concluido }: AvisoSemInglesProps) {
  const [enviando, setEnviando] = useState(false)
  const referencia = `traducao:${projeto_id}`
  const job_ativo = useFilaStore((s) =>
    s.jobs.some((j) => j.referencia === referencia && (j.status === 'pendente' || j.status === 'executando')),
  )
  const ativo = enviando || job_ativo
  // O observador é registrado uma vez por referência; o callback mais recente fica no ref.
  const concluido = useRef(on_concluido)
  useEffect(() => {
    concluido.current = on_concluido
  })

  useEffect(() => {
    return useFilaStore.getState().observar((job: JobFila, anterior: string | null) => {
      if (job.referencia !== referencia) return
      if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) {
        void useProjetoAtualStore.getState().recarregar()
        concluido.current()
      }
    })
  }, [referencia])

  async function completar(): Promise<void> {
    if (ativo) return
    setEnviando(true)
    try {
      const { jobs } = await completar_traducoes(projeto_id)
      for (const j of jobs ?? []) useFilaStore.getState().aplicar(j as never)
    } catch {
      // Falha de rede: o botão volta ao normal e o usuário pode tentar de novo.
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Alert variant="aviso" data-testid="aviso-sem-ingles">
      <TriangleAlert />
      <AlertDescription className="text-foreground">
        <p className="font-medium">{mensagem ?? 'Preencha o prompt em inglês antes de renderizar.'}</p>
        <Button type="button" size="sm" disabled={ativo} data-testid="completar-traducoes" onClick={() => void completar()}>
          {ativo && <Loader2 className="animate-spin" />}
          {ativo ? 'Completando as traduções…' : 'Completar as traduções'}
        </Button>
      </AlertDescription>
    </Alert>
  )
}
