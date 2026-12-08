// Contratos de /api/modelos (imagem-real-por-cena · D1/D2/D12): catálogo de pesos com estado
// de instalação e o evento SSE `modelo_progresso`.
import * as z from 'zod'

export const esquema_estado_modelo = z.enum(['instalado', 'ausente', 'baixando'])

export const esquema_modelo = z
  .object({
    id: z.string(),
    nome: z.string(),
    tipo: z.enum(['checkpoint', 'diffusion_model', 'text_encoder', 'vae', 'lora']),
    pacote: z.enum(['ltx', 'wan']).optional(),
    arquivo: z.string(),
    tamanho_bytes: z.number(),
    url: z.string(),
    descricao: z.string().optional(),
    licenca: z.string().optional(),
    gatilho: z.string().nullable().optional(),
    estado: esquema_estado_modelo,
  })
  .strict()

export const esquema_catalogo_modelos = z.object({ modelos: z.array(esquema_modelo) }).strict()

export const esquema_fase_modelo = z.enum(['baixando', 'verificando', 'concluido', 'erro'])

export const esquema_modelo_progresso = z
  .object({
    id: z.string(),
    fase: esquema_fase_modelo,
    bytes: z.number().optional(),
    total: z.number().optional(),
    erro: z.string().optional(),
    sugestao: z.string().optional(),
  })
  .strict()

export const esquema_resposta_instalar_modelo = z
  .object({ id: z.string(), estado: z.enum(['instalado', 'baixando']) })
  .strict()

export type EstadoModeloApi = z.infer<typeof esquema_estado_modelo>
export type Modelo = z.infer<typeof esquema_modelo>
export type CatalogoModelos = z.infer<typeof esquema_catalogo_modelos>
export type ModeloProgresso = z.infer<typeof esquema_modelo_progresso>
export type RespostaInstalarModelo = z.infer<typeof esquema_resposta_instalar_modelo>
