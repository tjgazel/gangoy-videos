// Configurações: "Plataformas de publicação" (cartões de provedor) e "Pasta de trabalho" (SecaoWorkspace).
import { listar_provedores, type ProvedorListadoApi } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CabecalhoPagina } from '@/componentes/comum/cabecalho_pagina'
import { CartaoProvedor } from '@/componentes/configuracoes/cartao_provedor'
import { SecaoWorkspace } from '@/componentes/sistema/secao_workspace'
import { use_carregar } from '@/hooks/use_carregar'
import { useEffect, useState } from 'react'

export default function Configuracoes() {
  const { dados, erro } = use_carregar(() => listar_provedores(), [])
  const [provedores, set_provedores] = useState<ProvedorListadoApi[]>([])
  useEffect(() => {
    if (dados) set_provedores(dados)
  }, [dados])

  // O cartão devolve o provedor já salvo: troca só ele, mantendo a ordem da lista.
  const trocar = (novo: ProvedorListadoApi) =>
    set_provedores((lista) => lista.map((p) => (p.id === novo.id ? novo : p)))

  return (
    <div className="mx-auto max-w-5xl p-6" data-testid="tela-configuracoes">
      <CabecalhoPagina titulo="Configurações" subtitulo="Plataformas de publicação e pasta de trabalho." />
      {erro != null && (
        <AlertaErro
          className="mb-4"
          testid="erro-provedores"
          erro="Não foi possível carregar os provedores. Abra o app pelo atalho ou reinicie-o."
        />
      )}
      <section className="mb-8" data-testid="secao-publicacao">
        <h2 className="mb-3 text-lg font-semibold">Plataformas de publicação</h2>
        <div className="grid gap-4">
          {provedores
            .filter((p) => p.secao === 'publicacao')
            .map((p) => (
              <CartaoProvedor key={p.id} provedor={p} on_atualizado={trocar} />
            ))}
        </div>
      </section>
      <section className="mb-8" data-testid="secao-workspace-config">
        <h2 className="mb-3 text-lg font-semibold">Pasta de trabalho</h2>
        <SecaoWorkspace />
      </section>
    </div>
  )
}
