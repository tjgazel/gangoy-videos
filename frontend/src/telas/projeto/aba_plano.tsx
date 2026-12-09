// Aba Plano: só o plano da história (resumo geral + episódios editáveis). Acompanha o job `enredo:<id>:final`
// da fila, permite salvar, aprovar (e ir para os episódios), gerar o plano de novo (com instrução opcional)
// e replanejar os próximos episódios. No modo resumo com documento, extrai e escolhe os fatos antes.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { DialogoReplanejar } from '@/componentes/serie/dialogo_replanejar'
import { AlertaGeracao } from '@/componentes/serie/plano/alerta_geracao'
import { DialogoExtrairDeNovo } from '@/componentes/serie/plano/dialogo_extrair_de_novo'
import { DialogoGerarPlano } from '@/componentes/serie/plano/dialogo_gerar_plano'
import { SecaoEnredo } from '@/componentes/serie/plano/secao_enredo'
import { SecaoFatos } from '@/componentes/serie/plano/secao_fatos'
import { SecaoPlano } from '@/componentes/serie/plano/secao_plano'
import { use_erro_envio } from '@/componentes/serie/plano/use_erro_envio'
import { use_fatos_plano } from '@/componentes/serie/plano/use_fatos_plano'
import { use_geracao_enredo } from '@/componentes/serie/plano/use_geracao_enredo'
import { use_plano_episodios } from '@/componentes/serie/plano/use_plano_episodios'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export default function AbaPlano() {
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const projeto_id = useProjetoAtualStore((s) => s.id)
  const erro = use_erro_envio()
  const geracao = use_geracao_enredo(projeto_id, erro)
  const fatos = use_fatos_plano(projeto_id, geracao.gerando, erro)
  const plano = use_plano_episodios({ projeto_id, gerando: geracao.gerando, erro, enfileirar: geracao.enfileirar })
  const [dialogo_plano, set_dialogo_plano] = useState(false)
  const [dialogo_extrair, set_dialogo_extrair] = useState(false)
  const [dialogo_replanejar, set_dialogo_replanejar] = useState(false)

  // Erro a mostrar: o do enfileiramento ou o do job (do enredo, ou da extração no modo resumo).
  const erro_visivel = erro.erro_envio ?? geracao.erro_job ?? (fatos.modo_resumo ? fatos.erro_job : null)
  const com_enredo = !!projeto?.enredo

  // Com enredo, o botão abre o diálogo (instrução opcional); sem enredo, gera direto.
  const pedir_gerar = (): void => (com_enredo ? set_dialogo_plano(true) : void geracao.gerar())

  return (
    <section className="mx-auto grid max-w-5xl gap-4 p-6" data-testid="aba-plano">
      <AlertaGeracao erro={erro_visivel} />
      {geracao.gerando && geracao.job && <ProgressoJob job={geracao.job} on_cancelar={geracao.cancelar} />}

      {fatos.modo_resumo ? (
        projeto_id && (
          <SecaoFatos
            projeto_id={projeto_id}
            job={fatos.job}
            extraindo={fatos.extraindo}
            gerando={geracao.gerando}
            tem_fatos={fatos.tem_fatos}
            pode_gerar_episodios={fatos.pode_gerar_episodios}
            lista_ref={fatos.lista_ref}
            on_alterado={fatos.set_fatos}
            on_nivel={(n) => void fatos.trocar_nivel(n)}
            on_extrair={() => void fatos.extrair()}
            on_extrair_de_novo={() => set_dialogo_extrair(true)}
            on_cancelar_extracao={fatos.cancelar_extracao}
            on_gerar_episodios={pedir_gerar}
          />
        )
      ) : (
        <SecaoEnredo gerando={geracao.gerando} com_enredo={com_enredo} com_erro={!!erro_visivel} on_gerar={pedir_gerar} />
      )}

      {plano.mostrar_episodios && (
        <SecaoPlano
          enredo={projeto?.enredo ?? ''}
          episodios={plano.episodios}
          com_documento={plano.com_documento}
          aprovado={plano.aprovado}
          salvando={plano.salvando}
          aprovando={plano.aprovando}
          gerando={geracao.gerando}
          plano_ref={plano.plano_ref}
          on_salvar={plano.salvar}
          on_alterado={plano.set_plano_alterado}
          on_aprovar={() => void plano.aprovar()}
        />
      )}

      {plano.pode_replanejar && (
        <div className="flex justify-end">
          <Button type="button" variant="secondary" data-testid="btn-replanejar" onClick={() => set_dialogo_replanejar(true)}>
            Replanejar os próximos episódios
          </Button>
        </div>
      )}

      <DialogoGerarPlano aberto={dialogo_plano} on_abrir_mudou={set_dialogo_plano} on_confirmar={(i) => void geracao.gerar(i)} />
      <DialogoExtrairDeNovo
        aberto={dialogo_extrair}
        on_abrir_mudou={set_dialogo_extrair}
        on_confirmar={() => { set_dialogo_extrair(false); void fatos.extrair() }}
      />
      <DialogoReplanejar aberto={dialogo_replanejar} on_abrir_mudou={set_dialogo_replanejar} on_confirmar={(i) => void plano.replanejar(i)} />
      {plano.dialogo_sair}
    </section>
  )
}
