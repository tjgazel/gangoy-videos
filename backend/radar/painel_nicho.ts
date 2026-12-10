// descobrir-canais · 3.2 · Painel do nicho, evolução entre buscas e comparação de temas (design D10;
// spec radar-nichos). Funções puras sobre dados já lidos; o relógio (`agora`, em ms) vem do chamador.
import {
  IDIOMAS_RADAR,
  type Busca,
  type Candidato,
  type EvolucaoBusca,
  type IdiomaRadar,
  type ItemComparacao,
  type PainelIdioma,
  type PainelNicho,
  type VariacaoNicho,
  type VariacaoPainel,
} from '../../compartilhado/contratos/radar'
import {
  INSCRITOS_PEQUENO_MAX,
  MESES_CANAL_NOVO,
  VIEWS_POR_INSCRITO_EM_ALTA,
  idade_meses,
  mediana,
  soma_views,
  videos_recentes,
  views_por_inscrito,
} from './pontuacao'

const CANAIS_CONCENTRACAO = 3

const CAMPOS_PAINEL = ['canais', 'novos', 'pequenos_em_alta', 'mediana_views', 'concentracao', 'fatia_dark'] as const

function painel_do_idioma(lista: Candidato[], agora: number): PainelIdioma {
  const recentes = lista.map((c) => videos_recentes(c.amostra, agora) ?? [])
  const views_30d = recentes.map(soma_views)
  const total = views_30d.reduce((s, v) => s + v, 0)
  const maiores = [...views_30d].sort((a, b) => b - a).slice(0, CANAIS_CONCENTRACAO)
  const triados = lista.filter((c) => c.triagem !== null)
  return {
    canais: lista.length,
    novos: lista.filter((c) => (idade_meses(c.criado_no_youtube, agora) ?? Infinity) <= MESES_CANAL_NOVO).length,
    pequenos_em_alta: lista.filter((c) => {
      const vpi = views_por_inscrito(c)
      return c.inscritos !== null && c.inscritos < INSCRITOS_PEQUENO_MAX && vpi !== null && vpi >= VIEWS_POR_INSCRITO_EM_ALTA
    }).length,
    mediana_views: mediana(recentes.flatMap((vs) => vs.flatMap((v) => (v.views === null ? [] : [v.views])))),
    concentracao: total > 0 ? maiores.reduce((s, v) => s + v, 0) / total : null,
    fatia_dark: triados.length > 0 ? triados.filter((c) => c.triagem!.veredito === 'sim').length / triados.length : null,
  }
}

// Painel por idioma do tema, sem os candidatos descartados.
export function calcular_painel(candidatos: Candidato[], idiomas: IdiomaRadar[], agora: number): PainelNicho {
  const painel: PainelNicho = {}
  for (const idioma of idiomas) {
    painel[idioma] = painel_do_idioma(candidatos.filter((c) => c.idioma === idioma && c.estado !== 'descartado'), agora)
  }
  return painel
}

function variacao_idioma(atual: PainelIdioma, anterior: PainelIdioma | undefined): VariacaoPainel {
  const v = {} as VariacaoPainel
  for (const campo of CAMPOS_PAINEL) {
    const a = atual[campo]
    const b = anterior?.[campo] ?? null
    v[campo] = a === null || b === null ? null : a - b
  }
  return v
}

// Buscas concluídas, da mais recente para a mais antiga, cada uma com a variação do painel por idioma.
export function evolucao_buscas(buscas: Busca[]): EvolucaoBusca[] {
  const concluidas = buscas
    .filter((b) => b.estado === 'concluida' && b.painel !== null)
    .sort((a, b) => (b.concluida_em ?? 0) - (a.concluida_em ?? 0))
  return concluidas.map((busca, i) => {
    const atual = busca.painel as PainelNicho
    const anterior = concluidas[i + 1]?.painel as PainelNicho | undefined
    const variacao: VariacaoNicho = {}
    for (const idioma of IDIOMAS_RADAR) {
      if (atual[idioma]) variacao[idioma] = variacao_idioma(atual[idioma], anterior?.[idioma])
    }
    return { busca, variacao }
  })
}

// Variação da nota e dos inscritos do candidato desde a busca anterior (nula sem anterior ou sem dado).
export function variacao_candidato(c: Pick<Candidato, 'nota' | 'inscritos' | 'anterior'>): { nota: number | null; inscritos: number | null } {
  const diferenca = (a: number | null, b: number | null | undefined) => (a === null || b === null || b === undefined ? null : a - b)
  return { nota: diferenca(c.nota, c.anterior?.nota), inscritos: diferenca(c.inscritos, c.anterior?.inscritos) }
}

// Painel e parecer da última busca concluída de cada tema; tema sem busca concluída vem "sem busca".
export function comparar_temas(temas: { tema_id: string; buscas: Busca[] }[]): ItemComparacao[] {
  return temas.map(({ tema_id, buscas }) => {
    const ultima = evolucao_buscas(buscas)[0]?.busca
    if (!ultima) return { tema_id, sem_busca: true }
    return { tema_id, sem_busca: false, busca_id: ultima.id, painel: ultima.painel as PainelNicho, parecer: ultima.parecer }
  })
}
