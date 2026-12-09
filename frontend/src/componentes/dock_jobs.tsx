// Dock de jobs no rodapé: job ativo com rótulo amigável e chip de status; o botão "Fila" abre o painel
// (popover para cima) com a lista e o "retomar"; ao concluir ou falhar, um aviso com ação "Ver fila" aparece acima do dock.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { CircleAlert, CircleCheck, Inbox, X } from 'lucide-react'
import { rotulo_job } from '@/rotulos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { GavetaFila } from '@/componentes/gaveta_fila'
import { ativos, com_erro, pendentes, useFilaStore, type JobFila } from '@/stores/fila'
import { cn } from '@/lib/utils'

// 7 s: tempo de ler e clicar na ação antes de o aviso sumir.
const DURACAO_AVISO_MS = 7000

interface Aviso {
  mensagem: string
  sucesso: boolean
}

export function DockJobs() {
  const jobs = useFilaStore((s) => s.jobs)
  const estado_conexao = useFilaStore((s) => s.estado_conexao)
  const navegar = useNavigate()
  const [painel_visivel, set_painel_visivel] = useState(false)
  const [aviso, set_aviso] = useState<Aviso | null>(null)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { ativo, n_pendentes, n_ativos, erros } = useMemo(() => {
    const estado = { jobs }
    const lista_ativos = ativos(estado)
    return { ativo: lista_ativos[0], n_ativos: lista_ativos.length, n_pendentes: pendentes(estado).length, erros: com_erro(estado).length }
  }, [jobs])

  const notificar = useCallback((mensagem: string, sucesso: boolean) => {
    set_aviso({ mensagem, sucesso })
    if (temporizador.current !== null) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => {
      set_aviso(null)
      temporizador.current = null
    }, DURACAO_AVISO_MS)
  }, [])

  // Toast com ação quando o job conclui (ou falha): só na transição de status,
  // para o carregamento inicial não disparar avisos antigos.
  useEffect(() => {
    const { carregar, conectar, observar } = useFilaStore.getState()
    void carregar()
    conectar()
    const desligar = observar((job: JobFila, anterior: string | null) => {
      const terminou = job.status === 'concluido' || job.status === 'erro'
      if (!terminou || anterior === job.status) return
      const sucesso = job.status === 'concluido'
      const nome = rotulo_job(job.nome)
      notificar(
        sucesso ? `Job “${nome}” concluído.` : `Job “${nome}” falhou${job.mensagem ? `: ${job.mensagem}` : '.'}`,
        sucesso,
      )
    })
    return () => {
      desligar()
      if (temporizador.current !== null) clearTimeout(temporizador.current)
      temporizador.current = null
    }
  }, [notificar])

  function cancelar_ativo(): void {
    if (!ativo) return
    useFilaStore
      .getState()
      .cancelar(ativo.id)
      .catch(() => notificar(`Não foi possível cancelar “${rotulo_job(ativo.nome)}”.`, false))
  }

  const resumo = n_pendentes > 0 ? `${n_pendentes} job(s) na fila` : 'Nenhum job na fila'

  return (
    <footer className="relative flex h-10 shrink-0 items-center overflow-hidden border-t bg-card px-3" data-testid="barra-global">
      {aviso && (
        <div
          className={cn(
            'fixed right-4 bottom-13 z-50 flex max-w-[min(420px,calc(100vw-2rem))] items-center gap-3 rounded-lg py-2 ps-3 pe-1 text-sm text-background shadow-md',
            aviso.sucesso ? 'bg-sucesso' : 'bg-destructive',
          )}
          data-testid="toast-fila"
        >
          {aviso.sucesso ? <CircleCheck className="size-4.5" /> : <CircleAlert className="size-4.5" />}
          <span className="grow" data-testid="toast-mensagem">
            {aviso.mensagem}
          </span>
          <Button size="xs" variant="ghost" data-testid="toast-ver-fila" onClick={() => set_painel_visivel(true)}>
            Ver fila
          </Button>
          <Button size="xs" variant="ghost" data-testid="toast-ver-jobs" onClick={() => void navegar('/jobs')}>
            Ver jobs
          </Button>
        </div>
      )}

      <div className="flex w-full items-center gap-3">
        {ativo ? (
          <div className="flex max-w-[520px] grow items-center gap-2" data-testid="barra-job-ativo">
            <div className="grow">
              <ProgressoJob compacto job={ativo} on_cancelar={cancelar_ativo} />
            </div>
            {ativo.gpu && (
              <Badge variant="outline" className="border-primary text-primary" data-testid="barra-job-gpu">
                {ativo.gpu}
              </Badge>
            )}
          </div>
        ) : (
          <span className="text-sm" data-testid="barra-resumo">
            {resumo}
          </span>
        )}
        <span className="grow" />
        {estado_conexao === 'caiu' && (
          <Badge variant="destructive" data-testid="barra-conexao">
            Desconectado
          </Badge>
        )}
        {erros > 0 && (
          <Button
            size="xs"
            variant="destructive"
            data-testid="alerta-erros"
            onClick={() => void navegar({ pathname: '/jobs', search: '?status=erro' })}
          >
            <CircleAlert />
            {erros} com erro
          </Button>
        )}
        <Popover open={painel_visivel} onOpenChange={set_painel_visivel}>
          <PopoverTrigger asChild>
            <Button size="sm" variant="ghost" aria-label="Abrir a fila de jobs" data-testid="abrir-painel">
              <Inbox />
              Fila ({n_pendentes + n_ativos})
            </Button>
          </PopoverTrigger>
          <PopoverContent side="top" align="end" className="max-h-[65vh] w-[420px] max-w-[calc(100vw-2rem)] overflow-auto" data-testid="painel-fila">
            <div className="mb-2 flex items-center justify-between border-b pb-1">
              <span className="text-sm font-medium">Fila de jobs</span>
              <Button size="icon-xs" variant="ghost" aria-label="Fechar a fila de jobs" data-testid="fechar-painel" onClick={() => set_painel_visivel(false)}>
                <X />
              </Button>
            </div>
            <GavetaFila on_erro={(m) => notificar(m, false)} />
          </PopoverContent>
        </Popover>
      </div>
    </footer>
  )
}
