// Dados de um episódio: resumo e páginas, vozes, memória (só concluído) e concluir/reabrir.
// Chama `on_alterado` depois de concluir, reabrir ou salvar a memória, para a tela recarregar.
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { concluir_episodio, reabrir_episodio, type Cena, type EpisodioApi } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Button } from '@/components/ui/button'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { MemoriaEpisodio } from './memoria_episodio'
import { VozesEpisodio } from './tela/vozes_episodio'

export interface DadosEpisodioProps {
  projeto_id: string
  episodio: EpisodioApi
  cenas_do_ep: Cena[]
  seguinte_tem_cenas: boolean
  on_alterado: () => void
}

// Texto do que falta para concluir (null = pode concluir): exige o vídeo final existente e em dia.
function motivo_para_concluir(episodio: EpisodioApi): string | null {
  const f = episodio.final
  if (!f?.existe) return 'Exporte o vídeo final do episódio na Montagem'
  if (f.desatualizado) return 'O vídeo final está desatualizado: exporte de novo'
  return null
}

export function DadosEpisodio({ projeto_id, episodio, cenas_do_ep, seguinte_tem_cenas, on_alterado }: DadosEpisodioProps) {
  const [erro, setErro] = useState<string | null>(null)
  const [alterando, setAlterando] = useState(false)
  const motivo_concluir = motivo_para_concluir(episodio)
  // A memória está sendo escrita (job `memoria_episodio` pendente ou executando).
  const jobs = use_jobs_de({ referencia: `memoria:${projeto_id}:ep_${episodio.numero}` })
  const escrevendo_memoria = jobs.some((j) => j.referencia === `memoria:${projeto_id}:ep_${episodio.numero}` && (j.status === 'pendente' || j.status === 'executando'))

  async function mudar_conclusao(concluir: boolean): Promise<void> {
    setErro(null)
    setAlterando(true)
    try {
      if (concluir) await concluir_episodio(projeto_id, episodio.numero)
      else await reabrir_episodio(projeto_id, episodio.numero)
      on_alterado()
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : concluir ? 'Falha ao concluir o episódio.' : 'Falha ao reabrir o episódio.')
    } finally {
      setAlterando(false)
    }
  }

  return (
    <div data-testid="dados-episodio">
      {episodio.resumo && <p className="mb-2 text-sm" data-testid="episodio-resumo">{episodio.resumo}</p>}
      {episodio.paginas && (
        <p className="mb-2 text-sm text-muted-foreground" data-testid="episodio-paginas">
          {episodio.paginas.includes('–') ? `Páginas ${episodio.paginas}` : `Página ${episodio.paginas}`}
        </p>
      )}
      <AlertaErro erro={erro} testid="erro-dados-episodio" className="mb-4" />
      <VozesEpisodio projeto_id={projeto_id} episodio={episodio} cenas_do_ep={cenas_do_ep} />
      {episodio.concluido && (
        <MemoriaEpisodio
          projeto_id={projeto_id} numero={episodio.numero} memoria={episodio.memoria}
          escrevendo={escrevendo_memoria} on_salvo={on_alterado}
        />
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {episodio.concluido ? (
          <Button type="button" variant="secondary" size="sm" disabled={seguinte_tem_cenas || alterando} data-testid="reabrir-episodio" onClick={() => void mudar_conclusao(false)}>
            {alterando && <Loader2 className="animate-spin" />}
            Reabrir
          </Button>
        ) : (
          <>
            {motivo_concluir && <span className="text-sm text-muted-foreground" data-testid="motivo-concluir">{motivo_concluir}</span>}
            <Button type="button" variant="secondary" size="sm" disabled={motivo_concluir !== null || alterando} data-testid="concluir-episodio" onClick={() => void mudar_conclusao(true)}>
              {alterando && <Loader2 className="animate-spin" />}
              Marcar como concluído
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
