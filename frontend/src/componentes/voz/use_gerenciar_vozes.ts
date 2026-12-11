// vozes-padrao · 4.11 · Dados e ações do modal "Gerenciar vozes": lista as vozes locais (padrão
// primeiro), ouve a prévia, renomeia, apaga e restaura as padrão. Recarrega a lista depois de cada
// alteração e chama `on_vozes_alteradas` para o pai.
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  excluir_voz_local, listar_vozes_locais, obter_vozes_padrao, renomear_voz_local, restaurar_vozes_padrao,
  type UsoVozApi, type VozLocalApi,
} from '@/api'
import { vozes_do_seletor, type VozSeletor } from '@/componentes/voz/ordem_vozes'
import { use_ouvir_voz } from './use_ouvir_voz'

const sem_prefixo = (id: string) => id.replace(/^voxcpm\//, '')
function mensagem_de(e: unknown, padrao: string): string {
  return e instanceof Error && e.message ? e.message : padrao
}

export function use_gerenciar_vozes(on_vozes_alteradas?: () => void) {
  const [vozes_api, set_vozes_api] = useState<VozLocalApi[]>([])
  const [carregando_lista, set_carregando_lista] = useState(true)
  const [faltam_padrao, set_faltam_padrao] = useState(0)
  const [erro, set_erro] = useState('')
  const previa = use_ouvir_voz()

  // A voz local vira a voz do seletor (id `voxcpm/<id>`), para reusar a ordem e as etiquetas.
  const vozes = useMemo<VozSeletor[]>(() => vozes_do_seletor(
    vozes_api.map((v) => ({
      id: v.voz_id, nome: v.nome, genero: v.genero, faixa_etaria: v.faixa_etaria ?? undefined,
      origem: v.tipo === 'clonada' ? 'clonada' : 'design', padrao: v.padrao,
      idioma: v.idioma, fonte: v.fonte, licenca: v.licenca, link_fonte: v.link_fonte,
    })),
    null, null,
  ), [vozes_api])

  // apagar-serie · 2.3: usos de cada voz (chave = id `voxcpm/<id>` do seletor).
  const usos_de = (id: string): UsoVozApi[] => vozes_api.find((v) => v.voz_id === id)?.usos ?? []

  const carregar = useCallback(async () => {
    try {
      set_vozes_api(await listar_vozes_locais())
    } catch (e) {
      set_erro(mensagem_de(e, 'Não foi possível carregar as vozes.'))
    } finally {
      set_carregando_lista(false)
    }
    // Falha ao ler o estado das vozes padrão não bloqueia: só some o "Restaurar".
    try {
      set_faltam_padrao((await obter_vozes_padrao()).faltam)
    } catch {
      set_faltam_padrao(0)
    }
  }, [])

  useEffect(() => { void carregar() }, [carregar])

  // Renomear: uma linha em edição por vez (abrir outra troca a anterior). Com erro, o campo fica aberto.
  const [editando, set_editando] = useState<string | null>(null)
  const [nome_editado, set_nome_editado] = useState('')
  const [salvando_nome, set_salvando_nome] = useState(false)
  function abrir_renomear(voz: VozSeletor): void {
    set_editando(voz.id)
    set_nome_editado(voz.nome)
  }
  function cancelar_renomear(): void {
    set_editando(null)
    set_nome_editado('')
  }
  async function salvar_renomear(): Promise<void> {
    if (!editando || salvando_nome) return
    set_salvando_nome(true)
    set_erro('')
    try {
      await renomear_voz_local(sem_prefixo(editando), nome_editado)
      cancelar_renomear()
      on_vozes_alteradas?.()
      await carregar()
    } catch (e) {
      set_erro(mensagem_de(e, 'Não foi possível renomear a voz.'))
    } finally {
      set_salvando_nome(false)
    }
  }

  // Exclusão: a voz escolhida fica aqui até o usuário confirmar ou cancelar.
  const [a_excluir, set_a_excluir] = useState<VozSeletor | null>(null)
  const [excluindo, set_excluindo] = useState(false)
  async function confirmar_exclusao(): Promise<void> {
    if (!a_excluir) return
    set_excluindo(true)
    set_erro('')
    try {
      await excluir_voz_local(sem_prefixo(a_excluir.id))
      on_vozes_alteradas?.()
      await carregar()
    } catch (e) {
      set_erro(mensagem_de(e, 'Não foi possível apagar a voz.'))
    } finally {
      set_excluindo(false)
      set_a_excluir(null)
    }
  }

  const [restaurando, set_restaurando] = useState(false)
  async function restaurar(): Promise<void> {
    set_restaurando(true)
    set_erro('')
    try {
      await restaurar_vozes_padrao()
      on_vozes_alteradas?.()
      await carregar()
    } catch (e) {
      set_erro(mensagem_de(e, 'Não foi possível restaurar as vozes padrão.'))
    } finally {
      set_restaurando(false)
    }
  }

  async function ouvir(id: string): Promise<void> {
    set_erro('')
    await previa.ouvir(id)
  }

  return {
    vozes, usos_de, carregando_lista, faltam_padrao,
    erro: erro || previa.erro, tocando: previa.carregando, ouvir,
    editando, nome_editado, set_nome_editado, salvando_nome, abrir_renomear, cancelar_renomear, salvar_renomear,
    a_excluir, set_a_excluir, excluindo, confirmar_exclusao, restaurando, restaurar,
  }
}

export type GerenciarVozesEstado = ReturnType<typeof use_gerenciar_vozes>
