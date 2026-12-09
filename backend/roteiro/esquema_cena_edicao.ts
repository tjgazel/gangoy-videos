// episodio-editavel · 1.2 · Edição parcial de cena (PATCH /api/projetos/:id/cenas/:ordem):
// qualquer subconjunto dos campos abaixo; corpo vazio ou chave desconhecida é rejeitado.
// Vazio/só espaços em `texto_fala` e `prompt_visual` viram null (sem fala / sem prompt).
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'

function texto_ou_nulo(max: number) {
  return z
    .string()
    .max(max)
    .transform((s) => (s.trim() === '' ? null : s.trim()))
}

export const esquema_cena_edicao = z
  .object({
    texto_fala:    texto_ou_nulo(600).optional(),
    falante:       z.string().trim().min(1).optional(),
    prompt_visual: texto_ou_nulo(400).optional(),
    prompt_visual_pt:      texto_ou_nulo(400).optional(),
    prompt_movimento:      texto_ou_nulo(200).optional(),
    prompt_movimento_pt:   texto_ou_nulo(200).optional(),
    descricao:     z.string().trim().min(1).optional(),
    duracao_s:     z.number().int().min(3).max(12).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Informe ao menos um campo: texto_fala, falante, prompt_visual, prompt_visual_pt, prompt_movimento, prompt_movimento_pt, descricao ou duracao_s.',
  })

export type CenaEdicao = z.infer<typeof esquema_cena_edicao>

export function validar_cena_edicao(json: unknown): ResultadoValidacao<CenaEdicao> {
  return validar(esquema_cena_edicao, json)
}
