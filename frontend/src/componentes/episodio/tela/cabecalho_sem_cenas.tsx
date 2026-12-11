// Parte do cabeçalho do episódio sem cenas: resumo/momentos (ou o trecho do documento), estado da escrita
// e "Gerar este episódio", que só vale com o episódio anterior concluído (ou o 1).
import { useState } from 'react'
import type { EpisodioApi } from '@/api'
import { Button } from '@/components/ui/button'

export interface CabecalhoSemCenasProps {
  episodio: EpisodioApi
  anterior_concluido: boolean
  ocupado: boolean
  on_gerar_cenas: () => void
  on_regerar: () => void
  /** O pacote do episódio foi aprovado (pacote-publicacao). Sem a prop, não bloqueia (pacote ainda carregando). */
  pacote_aprovado?: boolean
}

export function CabecalhoSemCenas({ episodio, anterior_concluido, ocupado, on_gerar_cenas, on_regerar, pacote_aprovado = true }: CabecalhoSemCenasProps) {
  const [trecho_aberto, setTrechoAberto] = useState(false)
  const sem_pacote = !pacote_aprovado
  const pode_gerar_este = !sem_pacote && (episodio.numero === 1 || anterior_concluido)

  return (
    <>
      <p className="mt-2 mb-1 text-sm font-medium" data-testid="ep-sem-cenas">Episódio sem cenas</p>
      {episodio.resumo && <p className="mb-1 text-sm" data-testid="ep-resumo">{episodio.resumo}</p>}
      {episodio.momentos?.length ? (
        <ul className="mb-2 list-disc pl-5 text-sm" data-testid="ep-momentos">
          {episodio.momentos.map((m, i) => <li key={i}>{m}</li>)}
        </ul>
      ) : episodio.texto_fonte ? (
        <div className="mb-2">
          <Button type="button" variant="ghost" size="sm" data-testid="ep-trecho-alternar" onClick={() => setTrechoAberto(!trecho_aberto)}>
            {trecho_aberto ? 'Ocultar o trecho do documento' : 'Ver o trecho do documento'}
          </Button>
          {trecho_aberto && <p className="whitespace-pre-wrap text-sm" data-testid="ep-trecho">{episodio.texto_fonte}</p>}
        </div>
      ) : null}
      {episodio.estado === 'andamento' ? (
        <p className="text-sm" data-testid="ep-escrevendo">Escrevendo as cenas…</p>
      ) : episodio.estado === 'erro' ? (
        <>
          {episodio.motivo && <p className="text-sm text-destructive" data-testid="ep-motivo">{episodio.motivo}</p>}
          <Button type="button" variant="secondary" size="sm" disabled={ocupado} data-testid="regerar-episodio" onClick={on_regerar}>
            Gerar de novo este episódio
          </Button>
        </>
      ) : (
        <>
          <Button type="button" size="sm" disabled={ocupado || !pode_gerar_este} data-testid="gerar-este-episodio" onClick={on_gerar_cenas}>
            Gerar este episódio
          </Button>
          {!pode_gerar_este && (
            <span className="ml-2 text-sm text-muted-foreground" data-testid="ep-motivo-bloqueio">
              {sem_pacote ? 'Aprove o pacote antes' : `Conclua o episódio ${episodio.numero - 1} antes`}
            </span>
          )}
        </>
      )}
    </>
  )
}
