// Estúdio do episódio: cabeçalho, player + inspector + linha do tempo (ou, sem linha do tempo, a grade de cenas
// com as pendências da narração), dados (vozes, memória, concluir) e vídeo final.
// Fina: os dados vêm de `use_estados_episodio`, as ações por cena de `use_acoes_cena` e a linha do tempo de `use_linha_do_tempo`.
import { useState } from 'react'
import { useParams } from 'react-router'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { ProgressoIndeterminado } from '@/componentes/comum/progresso_indeterminado'
import { CabecalhoEpisodio } from '@/componentes/episodio/cabecalho_episodio'
import { DadosEpisodio } from '@/componentes/episodio/dados_episodio'
import { DialogoPedirIa } from '@/componentes/episodio/dialogo_pedir_ia'
import { EstudioEpisodio } from '@/componentes/episodio/estudio/estudio_episodio'
import { PendenciasNarracao } from '@/componentes/episodio/estudio/pendencias_narracao'
import { pendencias_de_voz, use_linha_do_tempo } from '@/componentes/episodio/estudio/use_linha_do_tempo'
import { SecaoPacote } from '@/componentes/episodio/pacote/secao_pacote'
import { use_pacote } from '@/componentes/episodio/pacote/use_pacote'
import { FinalEpisodio } from '@/componentes/episodio/final_episodio'
import { GradeCenas, props_do_card, type GradeCenasProps } from '@/componentes/episodio/tela/grade_cenas'
import { use_acoes_cena } from '@/componentes/episodio/tela/use_acoes_cena'
import { audio_exigido } from '@/componentes/episodio/tela/estado_episodio'
import { use_derivados_episodio } from '@/componentes/episodio/tela/use_derivados_episodio'
import { use_estados_episodio } from '@/componentes/episodio/tela/use_estados_episodio'

export default function EditarEpisodio() {
  const params = useParams()
  const id = String(params.id)
  const n = Number(params.n)
  const e = use_estados_episodio(id, n)
  const d = use_derivados_episodio(n, e.episodios, e.voz, e.render, e.kits)
  const { erro, salvando, salvar, gerar } = use_acoes_cena(id, e.recarregar_tudo)
  const lt = use_linha_do_tempo(id, n)
  // Pacote do episódio (título, promessa, capa): aprovar enfileira o roteiro, então a tela recarrega junto.
  const pacote = use_pacote(id, n, () => void e.recarregar_tudo())
  // Sem resposta do pacote (carregando ou falha), o botão de gerar o episódio não é bloqueado.
  const pacote_aprovado = pacote.dados ? pacote.dados.estado === 'aprovado' : undefined
  // Ordem da cena aberta no diálogo "Pedir à IA"; nulo = fechado.
  const [cena_pedir_ia, setCenaPedirIa] = useState<number | null>(null)
  // Sobe a cada clique em "Assistir episódio"; o Estúdio toca do início.
  const [assistir_sinal, setAssistirSinal] = useState(0)
  const { episodio } = d

  const dados_grade: GradeCenasProps = {
    projeto_id: id, cenas: d.cenas, falantes: d.falantes, estados: d.estados, jobs_cena: d.jobs_cena, voz: e.voz,
    render: e.render, previas: e.previas, uso: e.uso, vozes: e.vozes, faixa: d.faixa, salvando,
    on_salvar: (ordem, campos) => void salvar(ordem, campos),
    on_gerar: (ordem, tipo) => void gerar(ordem, tipo),
    on_pedir_ia: setCenaPedirIa,
  }
  // Cenas que exigem voz e ainda não têm áudio (pendências já conhecidas no cliente).
  const sem_voz = d.cenas.filter((c) => audio_exigido(c.texto_fala, c.descricao) && !e.voz?.cenas.find((v) => v.ordem === c.ordem)?.audio)
  const tem_audio = !!e.voz?.cenas.some((v) => v.audio && d.cenas.some((c) => c.ordem === v.ordem))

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
            on_assistir={lt.dados ? () => setAssistirSinal((s) => s + 1) : undefined}
            pacote_aprovado={pacote_aprovado}
          />
          <SecaoPacote projeto_id={id} numero={n} pacote={pacote} tem_cenas={d.cenas.length > 0} />
          {erro && (
            <AlertaErro erro={erro.mensagem} testid="alerta-erro-episodio" className="my-4">
              {erro.sugestao && <p className="mt-1 text-sm">{erro.sugestao}</p>}
            </AlertaErro>
          )}
          {lt.carregando && d.cenas.length > 0 ? (
            <ProgressoIndeterminado className="my-4" aria-label="Carregando a linha do tempo" />
          ) : lt.dados ? (
            <EstudioEpisodio
              projeto_id={id} lt={lt} cenas={d.cenas} assistir_sinal={assistir_sinal}
              card_de={(c) => props_do_card(dados_grade, c)}
            />
          ) : (
            <>
              {d.cenas.length > 0 && (
                <PendenciasNarracao
                  pendencias={[...pendencias_de_voz(sem_voz.map((c) => c.ordem)), ...lt.pendencias_montagem]}
                  ocupado={lt.ocupado} pode_transcrever={tem_audio} erro={lt.erro}
                  on_montar={() => void lt.montar()} on_transcrever={() => void lt.transcrever()}
                />
              )}
              <GradeCenas {...dados_grade} />
            </>
          )}
          <DadosEpisodio
            projeto_id={id}
            episodio={episodio}
            cenas_do_ep={d.cenas}
            seguinte_tem_cenas={d.seguinte_tem_cenas}
            on_alterado={() => void e.recarregar_tudo()}
          />
          <FinalEpisodio
            projeto_id={id} episodio={episodio} multi={e.episodios.length > 1}
            on_exportado={() => void e.recarregar_tudo()}
            on_remontar={() => void lt.montar()}
          />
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
