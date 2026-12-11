// Estado e ações do formulário da aba Configurações: preenche do projeto do store, carrega os catálogos
// (vozes) e grava tudo num único `atualizar_projeto` (PUT de corpo completo).
// Mudar a ideia (ou a duração, havendo documento) pede confirmação, porque o plano e as cenas são
// gerados de novo (`gerar_enredo` depois do PUT).
import { useCallback, useEffect, useState } from 'react'
import {
  atualizar_projeto, gerar_enredo, listar_vozes, type Projeto, type Voz,
} from '@/api'
import type { DadosFormato, OrigemCampos } from '@compartilhado/contratos/formato'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export type ModoVoz = 'narrado' | 'personagens'
export type ModoDocumento = Projeto['modo_documento']
export type NivelResumo = Projeto['nivel_resumo']

export interface FormConfiguracoes {
  titulo: string
  ideia: string
  modo_voz: ModoVoz
  voz_narrador: string | null
  visual: string | null
  modo_video: string
  modelo_movimento: string
  fallback: boolean
  formato: DadosFormato
  origem_campos: OrigemCampos
  modo_documento: ModoDocumento
  nivel_resumo: NivelResumo
}

export function form_do_projeto(p: Projeto): FormConfiguracoes {
  return {
    titulo: p.titulo,
    ideia: p.descricao ?? '',
    modo_voz: p.modo_voz === 'personagens' ? 'personagens' : 'narrado',
    voz_narrador: p.voz_narrador ?? null,
    visual: p.visual ?? null,
    modo_video: p.modo_video,
    modelo_movimento: p.modelo_movimento ?? 'wan',
    fallback: p.fallback_ken_burns ?? false,
    formato: p.formato.dados,
    origem_campos: p.formato.origem_campos,
    modo_documento: p.modo_documento ?? 'resumo',
    nivel_resumo: p.nivel_resumo ?? 'equilibrado',
  }
}

const VAZIO: FormConfiguracoes = {
  titulo: '', ideia: '', modo_voz: 'narrado', voz_narrador: null,
  visual: null, modo_video: 'ken_burns', modelo_movimento: 'wan', fallback: false,
  // Só vale antes de o projeto chegar (a aba só monta com ele carregado).
  formato: null as unknown as DadosFormato, origem_campos: {},
  modo_documento: 'resumo', nivel_resumo: 'equilibrado',
}

export function use_form_configuracoes() {
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const recarregar = useProjetoAtualStore((s) => s.recarregar)
  const [form, set_form] = useState<FormConfiguracoes>(() => (projeto ? form_do_projeto(projeto) : VAZIO))
  const [vozes, set_vozes] = useState<Voz[]>([])
  const [salvando, set_salvando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)
  const [dialogo, set_dialogo] = useState(false)
  const [aviso_duracao, set_aviso_duracao] = useState(false)

  // Preenche de novo se o store for recarregado.
  useEffect(() => {
    if (projeto) set_form(form_do_projeto(projeto))
  }, [projeto])

  useEffect(() => {
    let ativo = true
    void listar_vozes().then(
      (vs) => { if (ativo) set_vozes(vs) },
      () => { /* sem a lista, o seletor de voz segue vazio */ },
    )
    return () => { ativo = false }
  }, [])

  const mudar = useCallback((parcial: Partial<FormConfiguracoes>) => set_form((f) => ({ ...f, ...parcial })), [])

  const ideia_alterada = form.ideia !== (projeto?.descricao ?? '')
  const duracao_alterada = !!projeto && form.formato.forma.duracao_min !== projeto.formato.dados.forma.duracao_min
  const tem_documento = !!projeto?.documento_nome
  // Só a duração mudou (a ideia não): o diálogo usa o texto próprio da duração.
  const dialogo_so_duracao = !ideia_alterada && duracao_alterada

  // `recarregar_formato_id` troca a cópia do formato pelo escolhido (o PUT não aceita junto com `formato`).
  async function salvar(regerar: boolean, recarregar_formato_id?: string): Promise<void> {
    if (!projeto) return
    set_dialogo(false)
    set_erro(null)
    const sem_doc_duracao = !recarregar_formato_id && !tem_documento && duracao_alterada
    set_salvando(true)
    try {
      // O PUT exige o corpo completo (campo ausente volta ao padrão).
      const atualizado = await atualizar_projeto(projeto.id, {
        titulo: form.titulo, descricao: form.ideia,
        resolucao: projeto.resolucao, duracao_cena_s: projeto.duracao_cena_s, num_cenas: projeto.num_cenas,
        modo_voz: form.modo_voz, visual: form.visual, voz_narrador: form.voz_narrador,
        modo_video: form.modo_video, modelo_movimento: form.modelo_movimento, fallback_ken_burns: form.fallback,
        ...(recarregar_formato_id ? { recarregar_formato_id } : { formato: form.formato }),
        modo_documento: form.modo_documento, nivel_resumo: form.nivel_resumo,
      })
      if (atualizado) set_form(form_do_projeto(atualizado))
      if (regerar) await gerar_enredo(projeto.id)
      await recarregar()
      set_aviso_duracao(sem_doc_duracao)
    } catch (e: unknown) {
      set_erro(e instanceof Error ? e.message : 'Não foi possível salvar as configurações.')
    } finally {
      set_salvando(false)
    }
  }

  function pedir_salvar(): void {
    set_erro(null)
    set_aviso_duracao(false)
    if (ideia_alterada || (duracao_alterada && tem_documento)) set_dialogo(true)
    else void salvar(false)
  }

  const recarregar_vozes = useCallback(async () => {
    try {
      set_vozes(await listar_vozes())
    } catch {
      // Mantém a lista anterior; o seletor segue funcionando.
    }
  }, [])

  return {
    projeto, form, mudar, vozes, salvando, erro, aviso_duracao,
    dialogo, fechar_dialogo: () => set_dialogo(false), dialogo_so_duracao, tem_documento,
    salvar, pedir_salvar, recarregar_vozes,
  }
}
