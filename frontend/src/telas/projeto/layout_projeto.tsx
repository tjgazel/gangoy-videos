// Layout do projeto: carrega o projeto_atual ao mudar o :id e mostra título, resumo, abas e a aba.
import { useEffect } from 'react'
import { Outlet, useParams } from 'react-router'
import { AbasNavegacao } from '@/componentes/comum/abas_navegacao'
import { CabecalhoPagina } from '@/componentes/comum/cabecalho_pagina'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

const ABAS = [
  { nome: 'episodios', rotulo: 'Episódios' },
  { nome: 'personagens', rotulo: 'Personagens' },
  { nome: 'plano', rotulo: 'Plano da história' },
  { nome: 'videos', rotulo: 'Vídeos finais' },
  { nome: 'configuracoes', rotulo: 'Configurações' },
]

export default function LayoutProjeto() {
  const id = String(useParams().id ?? '')
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const n_episodios = useProjetoAtualStore((s) => s.episodios.length)
  const erro = useProjetoAtualStore((s) => s.erro)
  const carregar = useProjetoAtualStore((s) => s.carregar)

  useEffect(() => {
    if (id) void carregar(id)
  }, [id, carregar])

  // Enquanto o projeto do :id atual não chegou, mostra carregando ou erro (e não a etapa).
  const pronto = projeto?.id === id

  // Resumo curto: quantidade de episódios; com documento, também o limite de minutos.
  const eps = `${n_episodios} ${n_episodios === 1 ? 'episódio' : 'episódios'}`
  const resumo = projeto?.documento_nome ? ['Documento', eps, `até ${projeto.formato.dados.forma.duracao_min} min`].join(' · ') : eps

  return (
    <div className="p-6 pb-16" data-testid="layout-projeto">
      {pronto && projeto ? (
        <>
          <CabecalhoPagina titulo={projeto.titulo} />
          <div className="mb-2 text-sm text-muted-foreground" data-testid="resumo-projeto">
            {resumo}
          </div>
          <AbasNavegacao
            rotulo="Etapas da série" className="mb-6"
            abas={ABAS.map((a) => ({ chave: a.nome, to: `/projetos/${id}/${a.nome}`, rotulo: a.rotulo, testid: `aba-${a.nome}` }))}
          />
          <Outlet />
        </>
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} on_tentar={() => void carregar(id)} />
      ) : (
        <EstadoTela estado="carregando" />
      )}
    </div>
  )
}
