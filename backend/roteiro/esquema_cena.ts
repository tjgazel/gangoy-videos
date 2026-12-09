// F1 · T-1 · Contrato de cena (C-8): registro completo gerado pelo servidor.
// `id` (UUID) e `seed` (hex SHA-256, 64 chars) são calculados pelo servidor;
// o esquema valida o output da API / o registro no banco, não a entrada do cliente.
// `ordem` é 1-based e única por projeto (DT-3).
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'

export const esquema_cena = z
  .object({
    id:        z.string().min(1),
    ordem:     z.number().int().min(1),
    descricao: z.string().min(1),
    seed:      z.string().length(64),
  })
  .strict()

export type Cena = z.infer<typeof esquema_cena>

export function validar_cena(json: unknown): ResultadoValidacao<Cena> {
  return validar(esquema_cena, json)
}
