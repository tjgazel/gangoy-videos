// descobrir-canais · 1.1 · Contrato do radar de nichos (spec radar-nichos): tema cadastrado, termos
// de busca revisados, veredito "é dark?" e parecer da IA local. Erros: { erro, sugestao } em pt-BR.
import * as z from 'zod'
import type { Referencia } from './referencias'

export const IDIOMAS_RADAR = ['pt', 'en'] as const
export type IdiomaRadar = (typeof IDIOMAS_RADAR)[number]
const esquema_idioma = z.enum(IDIOMAS_RADAR)

export const MAX_PALAVRAS_CHAVE = 10
export const MAX_EXCLUSOES = 20
export const MAX_TERMOS = 10
export const MAX_CARACTERES_TERMO = 80
export const MAX_CARACTERES_RESUMO = 400

// De 1 a 10 termos por idioma, até 80 caracteres cada. Idioma ausente = sem termos nele.
const esquema_lista_termos = z.array(z.string().trim().min(1).max(MAX_CARACTERES_TERMO)).min(1).max(MAX_TERMOS)
export const esquema_termos = z.object({ pt: esquema_lista_termos.optional(), en: esquema_lista_termos.optional() }).strict()
export type TermosTema = z.infer<typeof esquema_termos>

export const esquema_tema_entrada = z
  .object({
    nome: z.string().trim().min(1).max(80),
    palavras_chave: z.array(z.string().trim().min(1).max(MAX_CARACTERES_TERMO)).min(1).max(MAX_PALAVRAS_CHAVE),
    exclusoes: z.array(z.string().trim().min(1).max(MAX_CARACTERES_TERMO)).max(MAX_EXCLUSOES),
    idiomas: z.array(esquema_idioma).min(1).refine((l) => new Set(l).size === l.length, 'Idioma repetido.'),
    canal_id: z.string().nullable().optional(),
    termos: esquema_termos.optional(),
  })
  .strict()
export type TemaEntrada = z.infer<typeof esquema_tema_entrada>

const esquema_nivel = z.enum(['alta', 'media', 'baixa'])

export const esquema_parecer = z
  .object({
    oportunidade: esquema_nivel,
    saturacao: esquema_nivel,
    riscos: z.array(z.string().min(1)).max(3),
    angulos: z.array(z.string().min(1)).length(3),
    resumo: z.string().min(1).max(MAX_CARACTERES_RESUMO),
  })
  .strict()
export type Parecer = z.infer<typeof esquema_parecer>

export const esquema_triagem = z
  .object({
    veredito: z.enum(['sim', 'nao', 'incerto']),
    tem_rosto: z.boolean(),
    estilo: z.string().min(1),
    motivo: z.string().min(1),
  })
  .strict()
export type Triagem = z.infer<typeof esquema_triagem>

export type FonteBusca = 'api' | 'ytdlp'
export type EstadoBusca = 'pendente' | 'executando' | 'concluida' | 'erro'
export type EstadoCandidato = 'novo' | 'salvo' | 'descartado' | 'referencia'

// Custo de uma busca: chamadas de `search.list` e unidades das demais (design D3).
export interface CustoBusca {
  buscas: number
  unidades: number
}

export interface Tema {
  id: string
  nome: string
  idiomas: IdiomaRadar[]
  palavras_chave: string[]
  exclusoes: string[]
  termos: TermosTema
  canal_id: string | null
  criado_em: number
  atualizado_em: number
}

export interface Busca {
  id: string
  tema_id: string
  termos: TermosTema
  fonte: FonteBusca
  estado: EstadoBusca
  erro: string | null
  custo_estimado: CustoBusca | null
  custo_real: CustoBusca | null
  painel: unknown | null // número por idioma (calculado sem IA; formato definido em painel_nicho)
  parecer: Parecer | null
  criada_em: number
  concluida_em: number | null
}

export interface VideoAmostra {
  video_id: string
  titulo: string
  views: number | null
  publicado_em: string | null
  duracao_s: number
  thumbnail: string | null
}

export interface AnteriorCandidato {
  nota: number | null
  inscritos: number | null
  busca_id: string | null
}

export interface Candidato {
  id: string
  tema_id: string
  canal_yt_id: string
  nome: string
  url: string
  idioma: IdiomaRadar
  pais: string | null
  inscritos: number | null
  views_total: number | null
  num_videos: number | null
  criado_no_youtube: string | null // ISO
  amostra: VideoAmostra[]
  nota: number | null
  componentes: Record<string, number> | null
  anterior: AnteriorCandidato | null
  parcial: boolean
  triagem: Triagem | null
  estado: EstadoCandidato
  referencia_id: string | null
  busca_id: string | null
  criado_em: number
  atualizado_em: number
}

// ---- Respostas das rotas de tema e busca (descobrir-canais · 5.1) ----

export interface LimiteCota {
  usado: number
  limite: number
  saldo: number
}

export interface SaldoCota {
  buscas: LimiteCota // `search.list`: balde próprio de buscas por dia
  unidades: LimiteCota // demais métodos
  esgotada: boolean // o Google já recusou por cota hoje
  zera_em: string // ISO: meia-noite do fuso do Pacífico
}

// Última busca concluída do tema, para a lista do Radar.
export interface UltimaBusca {
  id: string
  concluida_em: number | null
  oportunidade: Parecer['oportunidade'] | null
}

export interface ResumoTema extends Tema {
  ultima_busca: UltimaBusca | null
}

export interface RespostaTema {
  tema: Tema
}

export interface RespostaTemas {
  temas: ResumoTema[]
}

export interface RespostaCusto {
  custo: CustoBusca
  cota: SaldoCota
}

export interface JobRadar {
  id: string
  referencia: string | null
}

export interface RespostaJobRadar {
  job: JobRadar
}

export interface RespostaBusca {
  busca: Busca
  job: JobRadar
}

// `fonte` ausente: pela API quando há chave, senão pelo yt-dlp.
export const esquema_pedido_busca = z.object({ fonte: z.enum(['api', 'ytdlp']).optional() }).strict()
export type PedidoBusca = z.infer<typeof esquema_pedido_busca>

// ---- Painel, evolução e comparação (descobrir-canais · 3.2 e 5.3) ----

export interface PainelIdioma {
  canais: number
  novos: number
  pequenos_em_alta: number
  mediana_views: number | null // vídeos dos últimos 30 dias, todos os canais juntos
  concentracao: number | null // fatia (0 a 1) das views de 30 dias nos 3 maiores canais
  fatia_dark: number | null // entre os triados (0 a 1)
}

export type PainelNicho = Partial<Record<IdiomaRadar, PainelIdioma>>
export type VariacaoPainel = { [K in keyof PainelIdioma]: number | null }
export type VariacaoNicho = Partial<Record<IdiomaRadar, VariacaoPainel>>

export interface EvolucaoBusca {
  busca: Busca
  variacao: VariacaoNicho // em relação à busca concluída anterior; nulos na primeira
}

export type ItemComparacao =
  | { tema_id: string; sem_busca: true }
  | { tema_id: string; sem_busca: false; busca_id: string; painel: PainelNicho; parecer: Parecer | null }

// ---- Respostas das rotas de candidato e comparação (descobrir-canais · 5.3) ----

export interface VariacaoCandidato {
  nota: number | null
  inscritos: number | null
}

export interface CandidatoDetalhado extends Candidato {
  variacao: VariacaoCandidato // desde a busca anterior; nulos sem anterior
  thumbnails: string[] // URLs da API para as thumbnails baixadas na triagem (dentro da pasta do tema)
}

// Detalhe do tema: ranking por idioma (da maior nota para a menor) e o histórico das buscas concluídas.
export interface DetalheTema {
  tema: Tema
  buscas: EvolucaoBusca[]
  ranking: Partial<Record<IdiomaRadar, CandidatoDetalhado[]>>
}

export const TRIAGENS_FILTRO = ['sim', 'nao', 'incerto', 'nao_avaliado'] as const

// Filtros do ranking (query string); sem nenhum, traz todos.
export const esquema_filtros_ranking = z
  .object({
    estado: z.enum(['novo', 'salvo', 'descartado', 'referencia']).optional(),
    triagem: z.enum(TRIAGENS_FILTRO).optional(),
    inscritos_min: z.coerce.number().int().min(0).optional(),
    inscritos_max: z.coerce.number().int().min(0).optional(),
  })
  .strict()
export type FiltrosRanking = z.infer<typeof esquema_filtros_ranking>

// `referencia` só vem do estudo do candidato, nunca desta rota.
export const esquema_estado_candidato = z.object({ estado: z.enum(['novo', 'salvo', 'descartado']) }).strict()

export interface RespostaCandidato {
  candidato: Candidato
}

export interface RespostaEstudoCandidato {
  candidato: Candidato
  referencia: Referencia
}

export interface RespostaComparacao {
  itens: ItemComparacao[]
}

export const MIN_TEMAS_COMPARACAO = 2
export const MAX_TEMAS_COMPARACAO = 4
