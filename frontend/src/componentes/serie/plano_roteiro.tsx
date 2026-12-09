// Revisão e edição do plano da história (resumo geral + episódios). Não chama a API:
// recebe os dados por props e entrega o PlanoEdicao em `on_salvar`.
import { useEffect, useImperativeHandle, useMemo, useState, type Ref } from 'react'
import type { EpisodioApi, PlanoEdicao } from '@/api'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { CartaoEpisodio } from './plano/cartao_episodio'
import {
  assinatura_do_plano,
  episodios_locais,
  montar_plano,
  nova_chave,
  plano_valido,
  type EpisodioLocal,
} from './plano/plano_modelo'

// A tela salva as edições pendentes antes de aprovar: lê o plano editado e se ele é válido.
export interface PlanoRoteiroRef {
  tem_alteracoes: () => boolean
  obter_plano: () => PlanoEdicao | null
}

interface Props {
  enredo: string
  episodios: EpisodioApi[]
  com_documento: boolean
  aprovado: boolean
  salvando?: boolean
  ref?: Ref<PlanoRoteiroRef>
  on_salvar: (plano: PlanoEdicao) => void
  on_alterado?: (alterado: boolean) => void
}

export function PlanoRoteiro({ enredo, episodios, com_documento, aprovado, salvando, ref, on_salvar, on_alterado }: Props) {
  const assinatura = assinatura_do_plano(enredo, episodios)
  const [enredo_local, set_enredo_local] = useState(enredo)
  const [lista, set_lista] = useState<EpisodioLocal[]>(() => episodios_locais(episodios))
  const [assinatura_vista, set_assinatura_vista] = useState(assinatura)

  // Conteúdo do plano mudou fora daqui (salvo, gerado de novo): recomeça das props.
  if (assinatura !== assinatura_vista) {
    set_assinatura_vista(assinatura)
    set_enredo_local(enredo)
    set_lista(episodios_locais(episodios))
  }

  const plano_local = useMemo(() => montar_plano(enredo_local.trim(), lista, com_documento), [enredo_local, lista, com_documento])
  const plano_original = useMemo(
    () =>
      montar_plano(
        enredo.trim(),
        episodios.map((e) => ({ titulo: e.titulo, resumo: e.resumo, momentos: (e.momentos ?? []).join('\n') })),
        com_documento,
      ),
    [enredo, episodios, com_documento],
  )
  const tem_alteracoes = JSON.stringify(plano_local) !== JSON.stringify(plano_original)
  const valido = plano_valido(lista, com_documento)

  useEffect(() => {
    on_alterado?.(tem_alteracoes)
  }, [tem_alteracoes, on_alterado])

  useImperativeHandle(ref, () => ({
    tem_alteracoes: () => tem_alteracoes,
    obter_plano: () => (valido ? plano_local : null),
  }), [tem_alteracoes, valido, plano_local])

  // Sem documento a lista é editável: acrescentar sempre; remover antes da aprovação (todos) ou,
  // depois, só os episódios sem cenas (os novos locais não têm cenas).
  const pode_editar_lista = !com_documento
  const cenas_do = (ep: EpisodioLocal): number => episodios.find((e) => e.numero === ep.origem)?.cenas ?? 0
  const pode_remover = (ep: EpisodioLocal): boolean => pode_editar_lista && (!aprovado || cenas_do(ep) === 0)

  const mudar = (chave: number, parcial: Partial<EpisodioLocal>) =>
    set_lista((atual) => atual.map((e) => (e.chave === chave ? { ...e, ...parcial } : e)))
  const acrescentar = () =>
    set_lista((atual) => [...atual, { chave: nova_chave(), origem: null, titulo: '', resumo: '', momentos: '' }])
  const remover = (chave: number) => set_lista((atual) => (atual.length > 1 ? atual.filter((e) => e.chave !== chave) : atual))

  return (
    <div className="grid gap-4" data-testid="plano-roteiro">
      <CampoFormulario rotulo="Resumo geral" id="plano-enredo">
        <Textarea rows={4} data-testid="plano-enredo" value={enredo_local} onChange={(e) => set_enredo_local(e.target.value)} />
      </CampoFormulario>

      {lista.map((ep, i) => (
        <CartaoEpisodio
          key={ep.chave}
          numero={i + 1}
          episodio={ep}
          com_documento={com_documento}
          pode_remover={pode_remover(ep)}
          remover_desabilitado={lista.length <= 1}
          on_mudar={(parcial) => mudar(ep.chave, parcial)}
          on_remover={() => remover(ep.chave)}
        />
      ))}

      <div className="flex items-center gap-3">
        {pode_editar_lista && (
          <Button type="button" variant="secondary" data-testid="plano-acrescentar" onClick={acrescentar}>
            Acrescentar episódio
          </Button>
        )}
        <span className="grow" />
        {tem_alteracoes && (
          <span className="text-sm text-aviso" data-testid="plano-alterado">Edições não salvas</span>
        )}
        <Button
          type="button"
          disabled={!tem_alteracoes || !valido || salvando}
          data-testid="plano-salvar"
          onClick={() => on_salvar(plano_local)}
        >
          {salvando ? 'Salvando…' : 'Salvar plano'}
        </Button>
      </div>
    </div>
  )
}
