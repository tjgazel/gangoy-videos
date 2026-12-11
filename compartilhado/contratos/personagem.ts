// Contrato de resposta de Personagem (D7): espelha `Personagem` de backend/personagens/personagens.ts.
import * as z from 'zod'
import { esquema_job } from './job'

// referencias-visuais · 2.2 · `referencia` da ficha (só leitura; vem do banco, sem ler o disco). Obrigatório no contrato.
export const esquema_referencia_ficha = z
  .object({
    aprovada: z.boolean(),
    url: z.string().nullable(),
    indice: z.number().int().min(1).max(4).nullable(),
    desatualizada: z.boolean(),
    candidatas: z.array(z.object({ indice: z.number().int().min(1).max(4), url: z.string() }).strict()),
    gerando: z.boolean(),
  })
  .strict()

export type ReferenciaFicha = z.infer<typeof esquema_referencia_ficha>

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
    referencia: esquema_referencia_ficha,
  })
  .strict()

export type PersonagemResposta = z.infer<typeof esquema_personagem>

// vozes-automaticas · 4.1 (D10) · POST /api/personagens/:id/voz-automatica → 202 com o job enfileirado.
export const esquema_resposta_voz_automatica = z.object({ job: esquema_job }).strict()

export type RespostaVozAutomatica = z.infer<typeof esquema_resposta_voz_automatica>
