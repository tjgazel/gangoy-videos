// Estado e ações da aba Radar (telas 6.3 a 6.6). Expõe:
//  - lista: temas, carregando, erro/fechar_erro ({ mensagem, sugestao }), tem_chave (API key do YouTube; null = não sabe), canais;
//  - tema aberto: aberto_id, detalhe (tema, buscas, ranking), filtros, custo (custo e saldo de cota), estudos (referência por candidato estudado aqui);
//  - jobs do tema aberto: jobs_do_tema, gerando_termos, buscando, gerando_parecer, triando (canal_yt_id em triagem);
//  - ações: abrir, definir_filtros, criar_tema/editar_tema (rejeitam com o erro da API, para o formulário), apagar_tema,
//    salvar_termos, gerar_termos, buscar, definir_estado, avaliar, estudar, gerar_parecer, comparar/fechar_comparacao.
// Ao fim de qualquer job `radar:<tema>:...` (SSE) a lista e o tema aberto são recarregados.
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  DetalheTema,
  EstadoCandidato,
  FiltrosRanking,
  FonteBusca,
  ItemComparacao,
  RespostaCusto,
  RespostaEstudoCandidato,
  ResumoTema,
  Tema,
  TemaEntrada,
  TermosTema,
} from '@compartilhado/contratos/radar'
import type { Referencia } from '@compartilhado/contratos/referencias'
import {
  apagar_tema_radar,
  avaliar_candidato_radar,
  buscar_radar,
  comparar_temas_radar,
  criar_tema_radar,
  definir_estado_candidato_radar,
  editar_tema_radar,
  estudar_candidato_radar,
  gerar_termos_radar,
  listar_canais,
  listar_provedores,
  listar_temas_radar,
  obter_custo_radar,
  obter_tema_radar,
  pedir_parecer_radar,
  type CanalNaLista,
} from '@/api'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { useFilaStore } from '@/stores/fila'

export interface ErroRadar {
  mensagem: string
  sugestao?: string
}

function erro_de(e: unknown): ErroRadar {
  const x = e as { message?: string; sugestao?: string }
  return { mensagem: x?.message || 'Algo deu errado.', sugestao: x?.sugestao }
}

export function use_radar() {
  const [temas, set_temas] = useState<ResumoTema[]>([])
  const [carregando, set_carregando] = useState(true)
  const [erro, set_erro] = useState<ErroRadar | null>(null)
  const [tem_chave, set_tem_chave] = useState<boolean | null>(null)
  const [canais, set_canais] = useState<CanalNaLista[]>([])
  const [aberto_id, set_aberto_id] = useState<string | null>(null)
  const [detalhe, set_detalhe] = useState<DetalheTema | null>(null)
  const [filtros, set_filtros] = useState<FiltrosRanking>({})
  const [custo, set_custo] = useState<RespostaCusto | null>(null)
  const [estudos, set_estudos] = useState<Record<string, Referencia>>({})
  const [comparacao, set_comparacao] = useState<ItemComparacao[] | null>(null)
  const aberto_ref = useRef<string | null>(null)
  const filtros_ref = useRef<FiltrosRanking>({})

  const recarregar_temas = useCallback(async () => {
    try {
      set_temas(await listar_temas_radar())
    } catch (e) {
      set_erro(erro_de(e))
    }
  }, [])

  // Só o tema ainda aberto recebe o resultado (abrir outro enquanto carrega descarta o atrasado).
  const carregar_detalhe = useCallback(async (id: string) => {
    try {
      const novo = await obter_tema_radar(id, filtros_ref.current)
      if (aberto_ref.current === id) set_detalhe(novo)
    } catch (e) {
      set_erro(erro_de(e))
    }
  }, [])

  const carregar_custo = useCallback(async (id: string) => {
    try {
      const novo = await obter_custo_radar(id)
      if (aberto_ref.current === id) set_custo(novo)
    } catch (e) {
      set_erro(erro_de(e))
    }
  }, [])

  const carregar_tema = useCallback((id: string) => Promise.all([carregar_detalhe(id), carregar_custo(id)]), [carregar_detalhe, carregar_custo])

  const abrir = useCallback(async (id: string | null) => {
    aberto_ref.current = id
    filtros_ref.current = {}
    set_aberto_id(id)
    set_filtros({})
    set_detalhe(null)
    set_custo(null)
    if (id) await carregar_tema(id)
  }, [carregar_tema])

  useEffect(() => {
    void (async () => {
      await recarregar_temas()
      set_carregando(false)
    })()
    listar_provedores()
      .then((lista) => set_tem_chave(lista.find((p) => p.id === 'youtube')?.credenciais?.api_key ?? false))
      .catch(() => set_tem_chave(null))
    listar_canais().then(set_canais).catch(() => set_canais([]))
  }, [recarregar_temas])

  useEffect(
    () =>
      useFilaStore.getState().observar((job, anterior) => {
        const [tipo, tema_id] = (job.referencia ?? '').split(':')
        if (tipo !== 'radar' || (job.status !== 'concluido' && job.status !== 'erro') || anterior === job.status) return
        void recarregar_temas()
        if (tema_id === aberto_ref.current) void carregar_tema(tema_id)
      }),
    [recarregar_temas, carregar_tema],
  )

  const jobs_do_tema = use_jobs_de({ tipo: 'radar', projeto_id: aberto_id ?? '' })
  const em_andamento = (nome: string) => jobs_do_tema.some((j) => j.nome === nome && (j.status === 'pendente' || j.status === 'executando'))
  const triando = jobs_do_tema
    .filter((j) => j.nome === 'triar_canal' && (j.status === 'pendente' || j.status === 'executando'))
    .map((j) => (j.referencia ?? '').split(':')[2])

  // Executa uma ação da API: o erro vai para `erro` e o resultado é null.
  async function tentar<T>(acao: () => Promise<T>): Promise<T | null> {
    set_erro(null)
    try {
      return await acao()
    } catch (e) {
      set_erro(erro_de(e))
      return null
    }
  }

  async function definir_filtros(novos: FiltrosRanking) {
    filtros_ref.current = novos
    set_filtros(novos)
    if (aberto_ref.current) await carregar_detalhe(aberto_ref.current)
  }

  // O formulário mostra o erro da API: estas duas rejeitam em vez de ir para `erro`.
  async function criar_tema(dados: TemaEntrada): Promise<Tema> {
    const tema = await criar_tema_radar(dados)
    await recarregar_temas()
    await abrir(tema.id)
    return tema
  }

  async function editar_tema(id: string, dados: TemaEntrada): Promise<Tema> {
    const tema = await editar_tema_radar(id, dados)
    await recarregar_temas()
    if (aberto_ref.current === id) await carregar_tema(id)
    return tema
  }

  async function apagar_tema(id: string) {
    const apagou = await tentar(async () => { await apagar_tema_radar(id); return true })
    if (!apagou) return
    set_temas((atual) => atual.filter((t) => t.id !== id))
    if (aberto_ref.current === id) await abrir(null)
  }

  // Grava os termos revisados no tema aberto (PUT do tema com os mesmos dados e os termos novos).
  async function salvar_termos(termos: TermosTema): Promise<boolean> {
    const tema = detalhe?.tema
    if (!tema) return false
    const salvo = await tentar(() =>
      editar_tema_radar(tema.id, {
        nome: tema.nome, palavras_chave: tema.palavras_chave, exclusoes: tema.exclusoes, idiomas: tema.idiomas, canal_id: tema.canal_id, termos,
      }),
    )
    if (!salvo) return false
    await carregar_tema(tema.id)
    return true
  }

  async function gerar_termos() {
    if (aberto_ref.current) await tentar(() => gerar_termos_radar(aberto_ref.current!))
  }

  // `fonte` ausente: pela API quando há chave, senão pelo yt-dlp. O progresso vem dos jobs (`buscando`).
  async function buscar(fonte?: FonteBusca) {
    if (aberto_ref.current) await tentar(() => buscar_radar(aberto_ref.current!, fonte))
  }

  async function definir_estado(candidato_id: string, estado: Exclude<EstadoCandidato, 'referencia'>) {
    if (await tentar(() => definir_estado_candidato_radar(candidato_id, estado))) {
      if (aberto_ref.current) await carregar_detalhe(aberto_ref.current)
    }
  }

  async function avaliar(candidato_id: string) {
    await tentar(() => avaliar_candidato_radar(candidato_id))
  }

  // Cadastra o canal e enfileira o estudo; a referência fica em `estudos[candidato_id]`.
  async function estudar(candidato_id: string): Promise<RespostaEstudoCandidato | null> {
    const resposta = await tentar(() => estudar_candidato_radar(candidato_id))
    if (!resposta) return null
    set_estudos((atual) => ({ ...atual, [candidato_id]: resposta.referencia }))
    if (aberto_ref.current) await carregar_detalhe(aberto_ref.current)
    return resposta
  }

  async function gerar_parecer() {
    if (aberto_ref.current) await tentar(() => pedir_parecer_radar(aberto_ref.current!))
  }

  // De 2 a 4 temas: painel e parecer da última busca de cada um, lado a lado.
  async function comparar(ids: string[]) {
    const itens = await tentar(() => comparar_temas_radar(ids))
    if (itens) set_comparacao(itens)
  }

  return {
    temas, carregando, erro, fechar_erro: () => set_erro(null), tem_chave, canais,
    aberto_id, detalhe, filtros, custo, estudos, comparacao, fechar_comparacao: () => set_comparacao(null),
    jobs_do_tema, gerando_termos: em_andamento('gerar_termos'), buscando: em_andamento('descobrir_canais'),
    gerando_parecer: em_andamento('avaliar_nicho'), triando,
    abrir, definir_filtros, criar_tema, editar_tema, apagar_tema, salvar_termos, gerar_termos, buscar,
    definir_estado, avaliar, estudar, gerar_parecer, comparar,
  }
}
