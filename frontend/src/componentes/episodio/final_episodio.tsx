// Seção "Vídeo final do episódio": o que a etapa Montagem faz, mas para UM episódio — linha do tempo das
// cenas dele, "Exportar episódio" com o progresso do job, a recusa por arquivos faltantes, o player
// (preload="none"), o aviso de desatualizado, os arquivos .srt/.vtt/.m4a e "Abrir pasta" (só no Electron).
// Props: `projeto_id`, `episodio` (EpisodioApi), `multi` (projeto com vários episódios) e `on_exportado`,
// chamado quando o job de exportação conclui, para a tela recarregar.
import { AlertTriangle, Download, FolderOpen, X } from 'lucide-react'
import type { EpisodioApi } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { use_final_episodio } from './use_final_episodio'

export interface FinalEpisodioProps {
  projeto_id: string
  episodio: EpisodioApi
  multi: boolean
  on_exportado?: () => void
  /** Remonta a linha do tempo (oferecido quando a exportação é recusada por ela estar desatualizada). */
  on_remontar?: () => void
}

export function FinalEpisodio(props: FinalEpisodioProps) {
  const f = use_final_episodio(props)
  const { erro, erro_abrir, job, arquivos } = f

  return (
    <section data-testid="final-episodio">
      <h3 className="mb-3 text-base font-medium">Vídeo final do episódio</h3>

      {erro && (
        <AlertaErro erro={erro.mensagem} className="mb-3" testid="alerta-erro-export">
          {erro.problemas.length > 0 && (
            <ul className="mt-1 ps-4 text-sm list-disc" data-testid="problemas-export">
              {erro.problemas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {erro.sugestao && <p className="mt-1 text-sm">{erro.sugestao}</p>}
          {erro.desatualizada && props.on_remontar && (
            <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={props.on_remontar}>
              Remontar linha do tempo
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon-xs" className="mt-1" aria-label="Fechar alerta" onClick={f.limpar_erro}>
            <X />
          </Button>
        </AlertaErro>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground">{Math.round(f.duracao_s)} s</span>
        {f.lufs != null && (
          <span className="text-sm text-muted-foreground" data-testid="final-lufs">
            {f.lufs.toFixed(1).replace('.', ',')} LUFS
          </span>
        )}
        <span className="grow" />
        <span title={f.motivo_sem_voz}>
          <Button size="sm" disabled={f.exportando || !!f.motivo_sem_voz} data-testid="btn-exportar-episodio" onClick={() => void f.exportar()}>
            <Download />
            {f.existe ? 'Exportar episódio de novo' : 'Exportar episódio'}
          </Button>
        </span>
      </div>

      {job && job.status !== 'concluido' && (
        <div className="mb-3">
          <ProgressoJob job={job} on_cancelar={f.cancelar} />
        </div>
      )}

      {f.existe && (
        <div data-testid="final-episodio-video">
          {f.desatualizado && (
            <Alert variant="aviso" className="mb-3" data-testid="aviso-desatualizado">
              <AlertTriangle />
              <AlertDescription className="text-foreground">
                Vídeo final desatualizado — exporte de novo (há cenas alteradas depois da última exportação).
              </AlertDescription>
            </Alert>
          )}
          <video src={f.src_video} controls preload="none" className="max-h-[360px] w-full" />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {arquivos.map((a) => (
              <a key={a.testid} href={a.url} download={a.arquivo} className="text-sm text-primary underline" data-testid={a.testid}>
                {a.rotulo}
              </a>
            ))}
            <span className="grow" />
            {f.pode_abrir && (
              <Button variant="secondary" size="sm" data-testid="btn-abrir-pasta" onClick={() => void f.abrir_pasta()}>
                <FolderOpen />
                Abrir pasta
              </Button>
            )}
          </div>
          {erro_abrir && (
            <p className="mt-2 text-sm text-destructive" data-testid="erro-abrir-pasta">
              {erro_abrir}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
