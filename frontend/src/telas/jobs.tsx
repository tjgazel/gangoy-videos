// Tela Jobs (fila-e-historico-jobs D5/D6): histórico paginado (50 por página) com filtro por
// situação, ações por estado e "Limpar concluídos" com confirmação.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { listar_projetos } from '@/api'
import { CabecalhoPagina } from '@/componentes/comum/cabecalho_pagina'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { BarraLote } from '@/componentes/fila/barra_lote'
import { FiltroJobs, valor_de_filtro } from '@/componentes/fila/filtro_jobs'
import { PaginacaoJobs } from '@/componentes/fila/paginacao_jobs'
import { TabelaJobs } from '@/componentes/fila/tabela_jobs'
import { use_historico_jobs } from '@/componentes/fila/use_historico_jobs'
import { use_selecao_jobs } from '@/componentes/fila/use_selecao_jobs'
import { Button } from '@/components/ui/button'
import { useFilaStore } from '@/stores/fila'

export default function Jobs() {
  const [params] = useSearchParams()
  const status = valor_de_filtro(params.get('status'))
  const h = use_historico_jobs(status)
  const sel = use_selecao_jobs({ jobs: h.jobs, carregar: h.carregar, set_erro: h.set_erro })
  const [dialogo, set_dialogo] = useState(false)
  const [projetos, set_projetos] = useState<Record<string, string>>({})

  useEffect(() => {
    let vivo = true
    listar_projetos()
      .then((lista) => {
        if (vivo) set_projetos(Object.fromEntries(lista.map((p) => [p.id, p.titulo])))
      })
      .catch(() => {
        // sem a lista de projetos, a coluna mostra "—"
      })
    return () => {
      vivo = false
    }
  }, [])

  const escolher = (valor: string) => {
    if (h.escolher(valor)) sel.limpar_selecao()
  }
  // O alerta do dock pode abrir /jobs?status=erro com a tela já aberta: o filtro segue a query.
  useEffect(() => {
    if (h.escolher(status)) sel.limpar_selecao()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  const ir_para = (p: number) => {
    sel.limpar_selecao()
    h.ir_para(p)
  }

  const limpar = async () => {
    set_dialogo(false)
    await sel.agir(() => useFilaStore.getState().limpar_concluidos())
  }

  return (
    <div className="mx-auto max-w-5xl p-6" data-testid="tela-jobs">
      <CabecalhoPagina titulo="Jobs" subtitulo="Histórico dos trabalhos em segundo plano." />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FiltroJobs filtro={h.filtro} on_escolher={escolher} />
        <div className="grow" />
        <Button type="button" variant="outline" data-testid="limpar-concluidos" onClick={() => set_dialogo(true)}>
          Limpar concluídos
        </Button>
      </div>

      {h.erro && (
        <p className="mb-2 text-destructive" data-testid="erro-jobs">
          {h.erro}
        </p>
      )}

      {sel.selecionados.length > 0 && (
        <BarraLote
          selecionados={sel.selecionados.length}
          aplicaveis_tentar={sel.aplicaveis_tentar}
          aplicaveis_descartar={sel.aplicaveis_descartar}
          ocupado={sel.em_lote}
          on_tentar={() => void sel.em_lote_acao('tentar')}
          on_descartar={() => void sel.em_lote_acao('descartar')}
          on_limpar={sel.limpar_selecao}
        />
      )}

      <TabelaJobs
        jobs={h.jobs}
        projetos={projetos}
        selecionados={sel.selecionados}
        todos_marcados={sel.todos_marcados}
        on_marcar_todos={sel.marcar_todos}
        on_selecionar={sel.alternar}
        on_agir={(acao) => void sel.agir(acao)}
      />

      <PaginacaoJobs pagina={h.pagina} paginas={h.paginas} on_ir={ir_para} />

      <DialogoConfirmar
        aberto={dialogo}
        titulo="Limpar concluídos"
        descricao="Remove do histórico só os jobs concluídos. Os com erro e os interrompidos continuam até serem descartados."
        texto_confirmar="Limpar"
        texto_cancelar="Voltar"
        testid_confirmar="confirmar-limpeza"
        testid_cancelar="cancelar-limpeza"
        on_confirmar={() => void limpar()}
        on_cancelar={() => set_dialogo(false)}
      />
    </div>
  )
}
