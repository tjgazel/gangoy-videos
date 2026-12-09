// F1 · T-1 · Contrato de personagem (C-8): entrada da API (criação).
// `seed` é calculado no servidor (DT-2: hex(sha256(projeto_id + ":" + nome)));
// não é campo do esquema de entrada do cliente.
// `projeto_id` não faz parte do body — vem da URL (`/api/projetos/:id/personagens`).
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'

export const esquema_personagem = z
  .object({
    nome:             z.string().min(1),
    // projetos-e-cast · só o nome é obrigatório: o visual pode vir depois (padrão vazio).
    descricao_visual: z.string().default(''),
    genero:           z.enum(['feminino', 'masculino']).nullish(),
    // F3 · T-2.2 · Voz na criação (spec personagens): opcional; ausente/null
    // deixa o personagem sem voz própria (falante do modo 'narrado').
    voz:              z.string().min(1).nullish(),
    // roteiro-e-objetos · tipo da ficha (padrão 'personagem').
    tipo:             z.enum(['personagem', 'objeto', 'cenario']).optional(),
    // vozes-por-idade · faixa etária opcional (ignorada em objeto e cenário).
    faixa_etaria:     z.enum(['crianca', 'adulto', 'idoso']).nullish(),
  })
  .strict()

export type PersonagemCriacao = z.infer<typeof esquema_personagem>

export function validar_personagem(json: unknown): ResultadoValidacao<PersonagemCriacao> {
  return validar(esquema_personagem, json)
}

// F3 · T-3.1 · Contrato da troca de voz (spec personagens): só o campo `voz`,
// string não vazia — vazio é rejeitado citando o campo (D-1: mensagem em pt-BR
// vem do zod).
export const esquema_voz_personagem = z
  .object({
    voz: z.string().min(1),
  })
  .strict()

export type VozPersonagem = z.infer<typeof esquema_voz_personagem>

export function validar_voz_personagem(json: unknown): ResultadoValidacao<VozPersonagem> {
  return validar(esquema_voz_personagem, json)
}

// projetos-e-cast · T-5.1 · Edição parcial (PATCH /api/personagens/:id): qualquer subconjunto
// de nome, descricao_visual, genero e voz; corpo vazio ou chave desconhecida é rejeitado.
export const esquema_edicao_personagem = z
  .object({
    nome:             z.string().trim().min(1).optional(),
    descricao_visual: z.string().optional(),
    descricao_visual_en: z
      .string()
      .transform((s) => (s.trim() === '' ? null : s.trim()))
      .optional(),
    genero:           z.enum(['feminino', 'masculino']).nullable().optional(),
    voz:              z.string().min(1).nullable().optional(),
    faixa_etaria:     z.enum(['crianca', 'adulto', 'idoso']).nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Informe ao menos um campo: nome, descricao_visual, descricao_visual_en, genero, voz ou faixa_etaria.',
  })

export type PersonagemEdicao = z.infer<typeof esquema_edicao_personagem>

export function validar_edicao_personagem(json: unknown): ResultadoValidacao<PersonagemEdicao> {
  return validar(esquema_edicao_personagem, json)
}
