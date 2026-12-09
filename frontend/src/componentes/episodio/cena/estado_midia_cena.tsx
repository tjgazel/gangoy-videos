// Parte de baixo da mídia da cena (sem prévia): voz à parte, selos por tipo, progresso e erro dos jobs.
import type { EstadoRender, EstadoVoz } from '@/api'
import { Badge } from '@/components/ui/badge'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { useFilaStore } from '@/stores/fila'

type TipoJob = 'voz' | 'imagem' | 'video'
const TIPOS: TipoJob[] = ['voz', 'imagem', 'video']
const ROTULO_GERANDO: Record<TipoJob, string> = { voz: 'Gerando voz', imagem: 'Gerando imagem', video: 'Gerando vídeo' }

export interface EstadoMidiaCenaProps {
  projeto_id: string
  ordem: number
  estado_render?: EstadoRender['cenas'][number] | null
  estado_voz?: EstadoVoz['cenas'][number] | null
  url_audio: string | null
  voz_usada?: string | null
  audio_exigido?: boolean
}

const SELO_AVISO = 'bg-aviso/15 text-aviso'

export function EstadoMidiaCena(p: EstadoMidiaCenaProps) {
  const jobs = use_jobs_de({ projeto_id: p.projeto_id })
  const referencia = (tipo: TipoJob) => `${tipo}:${p.projeto_id}:cena_${p.ordem}`
  const ativos = TIPOS.flatMap((tipo) => {
    const j = jobs.find((x) => x.referencia === referencia(tipo) && (x.status === 'pendente' || x.status === 'executando'))
    return j ? [{ tipo, job: j }] : []
  })
  const com_erro = jobs.filter((x) => x.status === 'erro' && TIPOS.some((t) => x.referencia === referencia(t)))
  const job_erro = com_erro.length ? com_erro[com_erro.length - 1] : null

  return (
    <>
      <div className="mt-2" data-testid="midia-voz">
        {p.url_audio ? (
          <div data-testid="midia-audio">
            <audio src={p.url_audio} controls preload="none" className="w-full" />
            {p.voz_usada && <span className="text-xs text-muted-foreground">Voz: {p.voz_usada}</span>}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">{p.audio_exigido ? 'Sem voz' : 'Sem fala'}</span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        {p.estado_voz?.desatualizada && <Badge className={SELO_AVISO} data-testid="selo-voz-desatualizada">Voz desatualizada</Badge>}
        {p.estado_render?.imagem_desatualizada && (
          <Badge className={SELO_AVISO} data-testid="selo-imagem-desatualizada">Imagem desatualizada</Badge>
        )}
        {p.estado_render?.video_desatualizado && (
          <Badge className={SELO_AVISO} data-testid="selo-video-desatualizado">Vídeo desatualizado</Badge>
        )}
      </div>

      {ativos.map((a) => (
        <div key={a.tipo} className="mt-2" data-testid={`midia-gerando-${a.tipo}`}>
          <Badge className="bg-info/15 text-info">{ROTULO_GERANDO[a.tipo]}</Badge>
          <ProgressoJob job={a.job} compacto on_cancelar={() => void useFilaStore.getState().cancelar(a.job.id)} />
        </div>
      ))}
      {job_erro && (
        <div className="mt-2" data-testid="midia-erro">
          <Badge className="bg-destructive/15 text-destructive">Erro</Badge>
          {job_erro.mensagem && <span className="ml-2 text-xs text-destructive">{job_erro.mensagem}</span>}
        </div>
      )}
    </>
  )
}
