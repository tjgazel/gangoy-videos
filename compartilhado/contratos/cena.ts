// Contrato de resposta de Cena (D7): espelha `Cena` de backend/roteiro/enredo.ts.
import * as z from 'zod'

export const esquema_cena = z
  .object({
    id: z.string(),
    projeto_id: z.string(),
    ordem: z.number(),
    descricao: z.string(),
    texto_fala: z.string().nullable(),
    falante: z.string().nullable(),
    duracao_s: z.number(),
    prompt_visual: z.string().nullable(),
    seed: z.string(),
    criado_em: z.number(),
    // episodios-e-documento · D1 · episódio da cena (padrão 1).
    episodio: z.number(),
    // Migration 018 · nomes do cast presentes na cena (null nas antigas) e variação (padrão 0).
    presentes: z.array(z.string()).nullable().optional(),
    variacao: z.number().optional(),
    // Migration 026 · pares português/inglês dos prompts.
    prompt_visual_pt: z.string().nullable().optional(),
    prompt_movimento: z.string().nullable().optional(),
    prompt_movimento_pt: z.string().nullable().optional(),
    traducao_desatualizada: z.object({ visual: z.boolean(), movimento: z.boolean() }).optional(),
    // vozes-gratis · 3.3 · Migration 037 · checagem de pronúncia (null até o job de voz checar).
    pronuncia_estado: z.enum(['ok', 'revisar', 'nao_verificada']).nullable().optional(),
    pronuncia_semelhanca: z.number().nullable().optional(),
    pronuncia_trecho: z.object({ esperado: z.string(), ouvido: z.string() }).nullable().optional(),
    pronuncia_em: z.number().nullable().optional(),
  })
  .strict()

export type CenaResposta = z.infer<typeof esquema_cena>
