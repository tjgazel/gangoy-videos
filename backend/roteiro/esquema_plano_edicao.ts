// resumo-geral-aprovado · 1.4 · Contrato da edição do plano (PUT /api/projetos/:id/plano):
// enredo geral e, por episódio, título, resumo e (sem documento) os momentos que viram os blocos.
// Objeto exato (D-1): campo desconhecido → rejeição com o nome do campo.
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'

export const esquema_episodio_edicao = z
  .object({
    numero:   z.number().int().min(1),
    titulo:   z.string().trim().min(1),
    resumo:   z.string().trim().min(1),
    momentos: z.array(z.string().min(1)).min(1).max(8).optional(),
  })
  .strict()

export const esquema_plano_edicao = z
  .object({
    enredo:    z.string().min(1),
    episodios: z.array(esquema_episodio_edicao).min(1).max(20),
  })
  .strict()

export type PlanoEdicao = z.infer<typeof esquema_plano_edicao>

export function validar_plano_edicao(json: unknown): ResultadoValidacao<PlanoEdicao> {
  return validar(esquema_plano_edicao, json)
}
