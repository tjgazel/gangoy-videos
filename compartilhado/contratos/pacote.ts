// pacote-publicacao · 1.1 (D2, D3, D8) · Contrato do pacote de publicação do episódio: títulos, promessa, capa,
// descrição e tags. Spec pacote-episodio: "Conteúdo gerado do pacote" e "Limites dos campos do pacote".
import * as z from 'zod'

export const ESTADOS_PACOTE = ['sem', 'rascunho', 'aprovado'] as const
export type EstadoPacote = (typeof ESTADOS_PACOTE)[number]

export const MAX_TITULO = 100
export const MAX_CAPA_TEXTO = 28
export const MAX_DESCRICAO = 5000
export const MAX_SOMA_TAGS = 500

/** Soma dos caracteres das tags contando as vírgulas que as separam (limite do YouTube). */
export const soma_tags = (tags: readonly string[]): number =>
  tags.reduce((s, t) => s + t.length, 0) + Math.max(0, tags.length - 1)

/** Resposta do modelo no job `gerar_pacote`: 5 títulos diferentes, promessa e capa (D3). */
export const resposta_ia_pacote_schema = z.strictObject({
  titulos: z.array(z.string().min(10).max(70)).length(5)
    .refine((t) => new Set(t.map((x) => x.trim().toLowerCase())).size === t.length, 'Os 5 títulos precisam ser diferentes entre si.'),
  promessa: z.string().min(1).max(200),
  capa: z.strictObject({
    conceito: z.string().min(1).max(300),
    texto: z.string().min(1).max(MAX_CAPA_TEXTO),
    prompt: z.string().min(1).max(600),
  }),
})
export type RespostaIaPacote = z.infer<typeof resposta_ia_pacote_schema>

/** Corpo do `PUT .../pacote`: qualquer subconjunto, sem campos desconhecidos. */
export const pedido_atualizar_pacote_schema = z.strictObject({
  titulos: z.array(z.string().min(1).max(MAX_TITULO)).max(5).optional(),
  titulo: z.string().max(MAX_TITULO).nullable().optional(),
  promessa: z.string().max(200).optional(),
  capa_conceito: z.string().max(300).optional(),
  capa_texto: z.string().max(MAX_CAPA_TEXTO).optional(),
  capa_prompt: z.string().max(600).optional(),
  descricao: z.string().max(MAX_DESCRICAO).optional(),
  tags: z.array(z.string()).optional(),
}).refine((p) => p.tags === undefined || soma_tags(p.tags) <= MAX_SOMA_TAGS, { message: 'As tags somam mais de 500 caracteres.', path: ['tags'] })
export type PedidoAtualizarPacote = z.infer<typeof pedido_atualizar_pacote_schema>

/** Resposta do modelo no job `gerar_descricao` (D8). */
export const resposta_descricao_schema = z.strictObject({
  descricao: z.string().min(1).max(1500),
  tags: z.array(z.string().min(1)).min(5).max(15),
})
export type RespostaDescricao = z.infer<typeof resposta_descricao_schema>

export interface Pacote {
  titulos: string[]
  titulo: string | null
  promessa: string
  capa_conceito: string
  capa_texto: string
  capa_prompt: string
  capa_variacao: number
  capa_assinatura: string | null
  aprovado_em: number | null
  assinatura_roteiro: string | null
  descricao: string
  tags: string[]
  criado_em: number
  atualizado_em: number
}

export interface ExemplosPacote {
  titulos: string[]
  ganchos: string[]
}

/** Resposta do `GET .../pacote`. */
export interface RespostaPacote {
  estado: EstadoPacote
  pacote: Pacote | null
  capa: { existe: boolean; desatualizada: boolean }
  roteiro_desatualizado: boolean
  exemplos: ExemplosPacote
  /** Pasta do episódio no disco (capa e arquivos do episódio), para "Abrir pasta"; nula sem alias. */
  pasta: string | null
}
