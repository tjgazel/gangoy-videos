// Estado e ações do formulário da aba Configurações: preenche do projeto do store, carrega os catálogos
// (Ollama, LoRAs, checkpoints, vozes) e grava tudo num único `atualizar_projeto` (PUT de corpo completo).
// Mudar a ideia (ou a duração, havendo documento) pede confirmação, porque o plano e as cenas são
// gerados de novo (`gerar_enredo` depois do PUT).
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  atualizar_projeto, gerar_enredo, listar_loras, listar_modelos, listar_modelos_ollama, listar_vozes,
  type Modelo, type Projeto, type Voz,
} from '@/api'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export type ModoVoz = 'narrado' | 'personagens'
export type ModoDocumento = Projeto['modo_documento']
export type NivelResumo = Projeto['nivel_resumo']

export interface FormConfiguracoes {
  titulo: string
  ideia: string
  modelo: string
  estilo: string | null
  checkpoint: string | null
  modo_voz: ModoVoz
  voz_narrador: string | null
  visual: string | null
  modo_video: string
  modelo_movimento: string
  fallback: boolean
  max_min: number
  modo_documento: ModoDocumento
  nivel_resumo: NivelResumo
}

export function form_do_projeto(p: Projeto): FormConfiguracoes {
  return {
    titulo: p.titulo,
    ideia: p.descricao ?? '',
    modelo: p.modelo,
    estilo: p.estilo ?? null,
    checkpoint: p.checkpoint ?? null,
    modo_voz: p.modo_voz === 'personagens' ? 'personagens' : 'narrado',
    voz_narrador: p.voz_narrador ?? null,
    visual: p.visual ?? null,
    modo_video: p.modo_video,
    modelo_movimento: p.modelo_movimento ?? 'ltx',
    fallback: p.fallback_ken_burns ?? false,
    max_min: p.max_min_episodio,
    modo_documento: p.modo_documento ?? 'resumo',
    nivel_resumo: p.nivel_resumo ?? 'equilibrado',
  }
}

const VAZIO: FormConfiguracoes = {
  titulo: '', ideia: '', modelo: '', estilo: null, checkpoint: null, modo_voz: 'narrado', voz_narrador: null,
  visual: null, modo_video: 'ken_burns', modelo_movimento: 'ltx', fallback: false, max_min: 5,
  modo_documento: 'resumo', nivel_resumo: 'equilibrado',
}

export function use_form_configuracoes() {
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const recarregar = useProjetoAtualStore((s) => s.recarregar)
  const [form, set_form] = useState<FormConfiguracoes>(() => (projeto ? form_do_projeto(projeto) : VAZIO))
  const [modelos_ollama, set_modelos_ollama] = useState<Array<{ nome: string; tamanho_bytes: number | null }>>([])
  const [loras, set_loras] = useState<string[]>([])
  const [checkpoints, set_checkpoints] = useState<Modelo[]>([])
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
    void Promise.allSettled([listar_modelos_ollama(), listar_loras(), listar_modelos(), listar_vozes()]).then(
      ([ollama, estilos, cps, vs]) => {
        if (!ativo) return
        if (ollama.status === 'fulfilled') set_modelos_ollama(ollama.value)
        if (estilos.status === 'fulfilled') set_loras(estilos.value)
        if (cps.status === 'fulfilled') set_checkpoints(cps.value)
        if (vs.status === 'fulfilled') set_vozes(vs.value)
      },
    )
    return () => { ativo = false }
  }, [])

  const mudar = useCallback((parcial: Partial<FormConfiguracoes>) => set_form((f) => ({ ...f, ...parcial })), [])

  const itens_modelo = useMemo(() => {
    const tamanho = (b: number | null) => (b == null ? '' : ` (${(b / 1_000_000_000).toFixed(1).replace('.', ',')} GB)`)
    const itens = modelos_ollama.map((m) => ({ valor: m.nome, titulo: `${m.nome}${tamanho(m.tamanho_bytes)}` }))
    // O modelo gravado continua escolhível mesmo que o Ollama não o liste agora.
    if (form.modelo && !itens.some((i) => i.valor === form.modelo)) itens.unshift({ valor: form.modelo, titulo: form.modelo })
    return itens
  }, [modelos_ollama, form.modelo])

  const ideia_alterada = form.ideia !== (projeto?.descricao ?? '')
  const duracao_alterada = form.max_min !== projeto?.max_min_episodio
  const tem_documento = !!projeto?.documento_nome
  // Só a duração mudou (a ideia não): o diálogo usa o texto próprio da duração.
  const dialogo_so_duracao = !ideia_alterada && duracao_alterada

  async function salvar(regerar: boolean): Promise<void> {
    if (!projeto) return
    set_dialogo(false)
    set_erro(null)
    const sem_doc_duracao = !tem_documento && duracao_alterada
    set_salvando(true)
    try {
      // O PUT exige o corpo completo (campo ausente volta ao padrão).
      const atualizado = await atualizar_projeto(projeto.id, {
        titulo: form.titulo, descricao: form.ideia, modelo: form.modelo, estilo: form.estilo,
        resolucao: projeto.resolucao, duracao_cena_s: projeto.duracao_cena_s, num_cenas: projeto.num_cenas,
        modo_voz: form.modo_voz, visual: form.visual, voz_narrador: form.voz_narrador, checkpoint: form.checkpoint,
        modo_video: form.modo_video, modelo_movimento: form.modelo_movimento, fallback_ken_burns: form.fallback,
        max_min_episodio: form.max_min, modo_documento: form.modo_documento, nivel_resumo: form.nivel_resumo,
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
    projeto, form, mudar, itens_modelo, loras, checkpoints, vozes, salvando, erro, aviso_duracao,
    dialogo, fechar_dialogo: () => set_dialogo(false), dialogo_so_duracao, tem_documento,
    salvar, pedir_salvar, recarregar_vozes,
  }
}
