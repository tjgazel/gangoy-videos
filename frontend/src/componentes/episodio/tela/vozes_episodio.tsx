// Seção "Vozes deste episódio": um seletor de voz por dono que fala nas cenas, com o alerta de continuidade.
import type { Cena, EpisodioApi } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { SeletorVoz } from '@/componentes/voz/seletor_voz'
import { use_vozes_episodio } from './use_vozes_episodio'

export interface VozesEpisodioProps {
  projeto_id: string
  episodio: EpisodioApi
  cenas_do_ep: Cena[]
}

export function VozesEpisodio({ projeto_id, episodio, cenas_do_ep }: VozesEpisodioProps) {
  const v = use_vozes_episodio(projeto_id, cenas_do_ep)
  return (
    <>
      <AlertaErro erro={v.erro} testid="erro-dados-episodio" className="mb-4" />
      {v.donos.length > 0 && v.vozes.length > 0 && (
        <div className="mb-4" data-testid="vozes-episodio">
          <div className="mb-2 text-sm font-medium">Vozes deste episódio</div>
          <div className="flex flex-wrap gap-3">
            {v.donos.map((d) => (
              <SeletorVoz
                key={d.chave}
                valor={v.voz_do(d)}
                items={v.vozes}
                idioma={v.idioma}
                projeto_id={v.projeto_id}
                label={d.nome}
                genero={d.chave === 'narrador' ? undefined : d.genero}
                dono={{ chave: d.chave, nome: d.nome }}
                uso={v.uso}
                ignorar_episodio={episodio.numero}
                className="min-w-[260px] flex-1"
                data-testid={`voz-episodio-${d.chave}`}
                on_change={(nova) => void v.trocar_voz(d.chave, nova)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  )
}
