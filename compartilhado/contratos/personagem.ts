// Contrato de resposta de Personagem (D7): espelha `Personagem` de backend/personagens/personagens.ts.
import * as z from 'zod'

export const esquema_personagem = z
  .object({
    id: z.string(),
    projeto_id: z.string(),
    nome: z.string(),
    descricao_visual: z.string(),
    seed: z.string(),
    voz: z.string().nullable(),
    genero: z.enum(['feminino', 'masculino']).nullable(),
    tipo: z.enum(['personagem', 'objeto', 'cenario']),
    // Migration 030 · faixa etária (nula = adulto); só personagens têm.
    faixa_etaria: z.enum(['crianca', 'adulto', 'idoso']).nullable(),
    origem: z.enum(['usuario', 'modelo']),
    criado_em: z.number(),
    // Migration 026 · lado inglês do par visual e marca de par desatualizado.
    descricao_visual_en: z.string().nullable().optional(),
    traducao_desatualizada: z.boolean().optional(),
  })
  .strict()

export type PersonagemResposta = z.infer<typeof esquema_personagem>
