// formatos · 1.1 (D2) · Contrato do formato de vídeo: forma, corpo, falas, tom, lições e estilo de cena.
// `dados` é `.strict()`; `origem_campos` diz de onde veio cada campo (o editor grava `voce` ao editar).
import * as z from 'zod'

export const TIPOS_CORPO = ['livre', 'lista', 'cronologia', 'misterio'] as const
export const MODOS_FALAS = ['dialogo', 'so_narrador'] as const
export const GRAFICOS_CENA = ['cartela', 'numero', 'citacao', 'lista'] as const
export const NIVEIS_EFEITOS = ['nenhum', 'poucos', 'frequentes'] as const
export const ORIGENS_CAMPO = ['pronto', 'medido', 'ia', 'voce'] as const
export const ORIGENS_FORMATO = ['referencias', 'zero', 'copia'] as const

export const forma_schema = z.strictObject({
  gancho: z.string().max(200),
  promessa_s: z.number().int().min(5).max(60),
  fechamento: z.string().max(200),
  ppm: z.number().int().min(100).max(200),
  duracao_min: z.number().int().min(3).max(10),
})

export const corpo_schema = z.strictObject({
  tipo: z.enum(TIPOS_CORPO),
  orientacao: z.string().max(300),
})

export const estilo_cena_schema = z.strictObject({
  proporcao_grafico: z.number().min(0).max(0.5),
  proporcao_video_ia: z.number().min(0).max(0.3),
  graficos: z.array(z.enum(GRAFICOS_CENA)),
  clima_musica: z.string().max(160),
  efeitos: z.enum(NIVEIS_EFEITOS),
})

export const dados_formato_schema = z.strictObject({
  forma: forma_schema,
  corpo: corpo_schema,
  falas: z.enum(MODOS_FALAS),
  tom: z.string().max(200),
  licoes: z.array(z.string().max(160)).max(5),
  estilo_cena: estilo_cena_schema,
})

/** Caminho do campo (`forma.ppm`) → origem. */
export const origem_campos_schema = z.record(z.string(), z.enum(ORIGENS_CAMPO))

/** Valor guardado em `projetos.formato` (cópia na série). */
export const formato_da_serie_schema = z.strictObject({
  dados: dados_formato_schema,
  origem_campos: origem_campos_schema,
})

/** Todos os caminhos de campo que levam origem. */
export const CAMINHOS_FORMATO = [
  'forma.gancho', 'forma.promessa_s', 'forma.fechamento', 'forma.ppm', 'forma.duracao_min',
  'corpo.tipo', 'corpo.orientacao', 'falas', 'tom', 'licoes',
  'estilo_cena.proporcao_grafico', 'estilo_cena.proporcao_video_ia', 'estilo_cena.graficos',
  'estilo_cena.clima_musica', 'estilo_cena.efeitos',
] as const

export type DadosFormato = z.infer<typeof dados_formato_schema>
export type OrigemCampo = (typeof ORIGENS_CAMPO)[number]
export type OrigemCampos = z.infer<typeof origem_campos_schema>
export type FormatoDaSerie = z.infer<typeof formato_da_serie_schema>
export type OrigemFormato = (typeof ORIGENS_FORMATO)[number]

/** Formato como a API o devolve (prontos e da biblioteca). */
export interface Formato {
  id: string
  nome: string
  descricao: string
  origem: OrigemFormato | 'pronto'
  referencias_ids: string[]
  dados: DadosFormato
  origem_campos: OrigemCampos
  criado_em: number
  atualizado_em: number
}

/** Corpo de `POST /api/formatos` (formato do zero ou salvo pelo usuário). */
export const pedido_criar_formato_schema = z.strictObject({
  nome: z.string().trim().min(1).max(80),
  descricao: z.string().max(300).optional(),
  dados: dados_formato_schema,
})

/** Corpo de `PUT /api/formatos/:id`. */
export const pedido_atualizar_formato_schema = z.strictObject({
  nome: z.string().trim().min(1).max(80).optional(),
  descricao: z.string().max(300).optional(),
  dados: dados_formato_schema.optional(),
})

export type PedidoCriarFormato = z.infer<typeof pedido_criar_formato_schema>
export type PedidoAtualizarFormato = z.infer<typeof pedido_atualizar_formato_schema>
export interface RespostaListaFormatos { formatos: Formato[] }
export interface RespostaFormato { formato: Formato }
