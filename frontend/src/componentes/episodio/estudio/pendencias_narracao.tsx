// Painel do Estúdio sem linha do tempo: lista o que falta em cada cena, "Transcrever falas" e "Montar linha do tempo"
// (desabilitado enquanto houver pendência). Também o aviso de linha do tempo desatualizada, com "Remontar".
// Props: `pendencias`, `ocupado`, `pode_transcrever`, `erro` e os callbacks `on_montar` / `on_transcrever`.
import { AlertTriangle } from 'lucide-react'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { PendenciaLinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'

export interface PendenciasNarracaoProps {
  pendencias: PendenciaLinhaDoTempo[]
  ocupado: boolean
  /** Alguma cena já tem áudio: habilita "Transcrever falas" (o servidor só enfileira as que faltam). */
  pode_transcrever: boolean
  erro?: { mensagem: string; sugestao: string | null } | null
  on_montar: () => void
  on_transcrever: () => void
}

export function PendenciasNarracao(p: PendenciasNarracaoProps) {
  return (
    <section className="my-4 rounded-lg border p-4" data-testid="pendencias-narracao">
      <h3 className="text-base font-medium">Linha do tempo do episódio</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Gere a voz das cenas e transcreva as falas; depois monte a linha do tempo para ver e ouvir o episódio no player.
      </p>
      {p.pendencias.length > 0 && (
        <ul className="mt-2 list-disc ps-5 text-sm text-aviso" data-testid="lista-pendencias">
          {p.pendencias.map((x) => (
            <li key={`${x.numero}-${x.motivo}`}>{x.motivo}</li>
          ))}
        </ul>
      )}
      {p.erro && (
        <AlertaErro erro={p.erro.mensagem} className="mt-3" testid="alerta-erro-linha">
          {p.erro.sugestao && <p className="mt-1 text-sm">{p.erro.sugestao}</p>}
        </AlertaErro>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={p.ocupado || !p.pode_transcrever} onClick={p.on_transcrever}>
          Transcrever falas
        </Button>
        <Button type="button" disabled={p.ocupado || p.pendencias.length > 0} onClick={p.on_montar}>
          Montar linha do tempo
        </Button>
      </div>
    </section>
  )
}

export interface AvisoDesatualizadaProps {
  ocupado: boolean
  on_remontar: () => void
}

export function AvisoDesatualizada({ ocupado, on_remontar }: AvisoDesatualizadaProps) {
  return (
    <Alert variant="aviso" className="my-3" data-testid="aviso-linha-desatualizada">
      <AlertTriangle />
      <AlertDescription className="flex flex-wrap items-center gap-3 text-foreground">
        A linha do tempo está desatualizada: as cenas ou as vozes mudaram depois da última montagem.
        <Button type="button" size="sm" variant="secondary" disabled={ocupado} onClick={on_remontar}>
          Remontar linha do tempo
        </Button>
      </AlertDescription>
    </Alert>
  )
}
