// Contrato de GET /api/projetos/:id/pipeline (estudio-shell-ui, design §4).
import * as z from 'zod'

export const ORDEM_ETAPAS = ['roteiro', 'personagens', 'cenas', 'voz', 'render', 'montagem'] as const

export const ESTADOS_ETAPA = ['bloqueada', 'pendente', 'andamento', 'pronta', 'erro'] as const

export const esquema_etapa = z
  .object({
    id: z.enum(ORDEM_ETAPAS),
    estado: z.enum(ESTADOS_ETAPA),
    feitas: z.number(),
    total: z.number(),
    motivo: z.string().optional(),
  })
  .strict()

export const esquema_pipeline = z
  .object({
    etapas: z.array(esquema_etapa),
    // voz-exclusiva-personagem · 3.1 · nomes dos personagens sem voz no modo "personagens" (vazio no narrado).
    personagens_sem_voz: z.array(z.string()).optional(),
  })
  .strict()

export type Etapa = z.infer<typeof esquema_etapa>
export type IdEtapa = Etapa['id']
export type EstadoEtapa = Etapa['estado']
export type Pipeline = z.infer<typeof esquema_pipeline>
