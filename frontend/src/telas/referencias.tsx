// Tela Referências: cadastro por link ou arquivo, lista dos canais com estado, seleção editável de
// 1 a 10 vídeos, "Estudar" e progresso. A lógica fica em `use_referencias`.
import { CabecalhoPagina } from '@/componentes/comum/cabecalho_pagina'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { AlertaErroReferencia } from '@/componentes/referencias/alerta_erro_referencia'
import { CartaoReferencia } from '@/componentes/referencias/cartao_referencia'
import { FormularioAdicionar } from '@/componentes/referencias/formulario_adicionar'
import { use_referencias } from '@/componentes/referencias/use_referencias'
import { use_confirmar } from '@/hooks/use_confirmar'

export default function Referencias() {
  const r = use_referencias()
  const { confirmar, dialogo } = use_confirmar()

  return (
    <div className="mx-auto max-w-5xl pb-6" data-testid="tela-referencias">
      <CabecalhoPagina titulo="Referências" subtitulo="Canais e vídeos estudados localmente para guiar o estilo." />
      <FormularioAdicionar
        adicionando={r.adicionando}
        enviando={r.enviando}
        progresso_envio={r.progresso_envio}
        on_adicionar={r.adicionar}
        on_enviar_arquivo={(a) => void r.enviar_arquivo(a)}
      />
      <AlertaErroReferencia erro={r.erro} on_fechar={r.fechar_erro} />

      {r.carregando && <EstadoTela estado="carregando" />}
      {!r.carregando && r.referencias.length === 0 && (
        <EstadoTela estado="vazio" texto_vazio="Nenhuma referência ainda. Cole o link de um canal ou envie um vídeo." />
      )}

      {r.referencias.map((ref) => (
        <CartaoReferencia
          key={ref.id}
          referencia={ref}
          aberta={r.aberta === ref.id}
          selecao={r.selecao}
          estudando={r.estudando}
          on_alternar={() => void r.alternar(ref.id)}
          on_marcar={r.marcar}
          on_estudar={() => void r.estudar(ref)}
          on_refazer={() => void r.estudar_de_novo(ref)}
          on_excluir={() => {
            void confirmar({
              titulo: 'Excluir referência',
              descricao: `Apaga "${ref.nome}", as fichas e os quadros guardados.`,
              texto_confirmar: 'Excluir',
              destrutivo: true,
            }).then((ok) => { if (ok) void r.excluir(ref) })
          }}
        />
      ))}
      {dialogo}
    </div>
  )
}
