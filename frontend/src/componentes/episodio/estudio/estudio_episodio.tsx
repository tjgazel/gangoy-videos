// Estúdio do episódio com linha do tempo montada: player no centro, inspector da cena à direita e a linha do tempo
// embaixo, tudo lendo a mesma linha do tempo. Props: `projeto_id`, `lt` (retorno de `use_linha_do_tempo`, com `dados`),
// `cenas` do episódio, `card_de` (props do card da cena) e `assistir_sinal` (a cada aumento toca do início).
import { useEffect, useState } from 'react'
import type { Cena } from '@/api'
import type { CardCenaEdicaoProps } from '../card_cena_edicao'
import { AvisoDesatualizada } from './pendencias_narracao'
import { InspectorCena } from './inspector_cena'
import { LinhaDoTempoEstudio } from './linha_do_tempo_estudio'
import { PlayerEstudio } from './player_estudio'
import type { use_linha_do_tempo } from './use_linha_do_tempo'
import { use_player_estudio } from './use_player_estudio'
import { AlertaErro } from '@/componentes/comum/alerta_erro'

export interface EstudioEpisodioProps {
  projeto_id: string
  lt: ReturnType<typeof use_linha_do_tempo>
  cenas: Cena[]
  card_de: (c: Cena) => CardCenaEdicaoProps
  assistir_sinal: number
}

export function EstudioEpisodio({ projeto_id, lt, cenas, card_de, assistir_sinal }: EstudioEpisodioProps) {
  const resposta = lt.dados!
  const linha = resposta.linha_do_tempo
  const p = use_player_estudio(linha)
  const [selecionada, setSelecionada] = useState<string | null>(null)
  const { tocar_do_inicio } = p

  useEffect(() => {
    if (assistir_sinal > 0) tocar_do_inicio()
    // Só reage ao pedido novo de "Assistir episódio".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistir_sinal])

  // Sem seleção (ou com a cena removida), o inspector mostra a cena sob a agulha.
  const id_inspector = cenas.some((c) => c.id === selecionada) ? selecionada : (p.cena_atual?.cena_id ?? null)
  const cena = cenas.find((c) => c.id === id_inspector) ?? null

  return (
    <section className="my-4 flex flex-col gap-4" data-testid="estudio-episodio">
      {resposta.desatualizada && <AvisoDesatualizada ocupado={lt.ocupado} on_remontar={() => void lt.montar()} />}
      {lt.erro && (
        <AlertaErro erro={lt.erro.mensagem} testid="alerta-erro-linha">
          {lt.erro.sugestao && <p className="mt-1 text-sm">{lt.erro.sugestao}</p>}
        </AlertaErro>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_minmax(360px,440px)]">
        <PlayerEstudio projeto_id={projeto_id} linha_do_tempo={linha} versao={lt.versao} p={p} />
        {cena && (
          <div className="max-h-[calc(52vh+3.5rem)] overflow-y-auto">
            <InspectorCena
              cena_id={cena.id} resposta={resposta} card={card_de(cena)} ocupado={lt.ocupado}
              on_ajustar={(patch) => void lt.ajustar(patch)}
            />
          </div>
        )}
      </div>
      <LinhaDoTempoEstudio
        linha_do_tempo={linha} cenas={cenas} tempo_s={p.tempo_s} cena_atual_id={p.cena_atual?.cena_id ?? null}
        selecionada_id={id_inspector}
        on_selecionar={(item) => { setSelecionada(item.cena_id); p.ir_para(item.inicio_s) }} on_buscar={p.ir_para}
      />
    </section>
  )
}
