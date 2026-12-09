// Página única do episódio: cabeçalho, grade de cenas editáveis, dados (vozes, memória, concluir) e vídeo final.
// Fina: os dados vêm de `use_estados_episodio`, as ações por cena de `use_acoes_cena` e a composição, dos componentes.
import { useState } from 'react'
import { useParams } from 'react-router'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CabecalhoEpisodio } from '@/componentes/episodio/cabecalho_episodio'
import { DadosEpisodio } from '@/componentes/episodio/dados_episodio'
import { DialogoPedirIa } from '@/componentes/episodio/dialogo_pedir_ia'
import { FinalEpisodio } from '@/componentes/episodio/final_episodio'
import { GradeCenas } from '@/componentes/episodio/tela/grade_cenas'
import { use_acoes_cena } from '@/componentes/episodio/tela/use_acoes_cena'
import { use_derivados_episodio } from '@/componentes/episodio/tela/use_derivados_episodio'
import { use_estados_episodio } from '@/componentes/episodio/tela/use_estados_episodio'

export default function EditarEpisodio() {
  const params = useParams()
  const id = String(params.id)
  const n = Number(params.n)
  const e = use_estados_episodio(id, n)
  const d = use_derivados_episodio(n, e.episodios, e.voz, e.render, e.pacotes)
  const { erro, salvando, salvar, gerar } = use_acoes_cena(id, e.recarregar_tudo)
  // Ordem da cena aberta no diálogo "Pedir à IA"; nulo = fechado.
  const [cena_pedir_ia, setCenaPedirIa] = useState<number | null>(null)
  const { episodio } = d

  return (
    <div className="p-6" data-testid="editar-episodio">
      {episodio && (
        <>
          <CabecalhoEpisodio
            projeto_id={id}
            episodio={episodio}
            total_episodios={e.episodios.length}
            anterior_concluido={d.anterior_concluido}
            progresso={d.progresso}
            pesos_video_ok={d.pesos_video_ok}
          />
          {erro && (
            <AlertaErro erro={erro.mensagem} testid="alerta-erro-episodio" className="my-4">
              {erro.sugestao && <p className="mt-1 text-sm">{erro.sugestao}</p>}
            </AlertaErro>
          )}
          <GradeCenas
            projeto_id={id}
            cenas={d.cenas}
            falantes={d.falantes}
            estados={d.estados}
            jobs_cena={d.jobs_cena}
            voz={e.voz}
            render={e.render}
            previas={e.previas}
            uso={e.uso}
            vozes={e.vozes}
            faixa={d.faixa}
            salvando={salvando}
            on_salvar={(ordem, campos) => void salvar(ordem, campos)}
            on_gerar={(ordem, tipo) => void gerar(ordem, tipo)}
            on_pedir_ia={setCenaPedirIa}
          />
          <DadosEpisodio
            projeto_id={id}
            episodio={episodio}
            cenas_do_ep={d.cenas}
            seguinte_tem_cenas={d.seguinte_tem_cenas}
            on_alterado={() => void e.recarregar_tudo()}
          />
          <FinalEpisodio projeto_id={id} episodio={episodio} multi={e.episodios.length > 1} on_exportado={() => void e.recarregar_tudo()} />
        </>
      )}
      <DialogoPedirIa
        projeto_id={id}
        ordem={cena_pedir_ia}
        cena={d.cenas.find((c) => c.ordem === cena_pedir_ia) ?? null}
        on_fechar={() => setCenaPedirIa(null)}
        on_aplicado={() => void e.recarregar_tudo()}
      />
    </div>
  )
}
