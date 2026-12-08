// Corpo opcional de POST /api/voz/:id (D3): só as cenas pedidas; ausente = todas.
import * as z from 'zod'

export const esquema_pedido_voz = z
  .object({
    cenas: z.array(z.number().int().min(1)).min(1).optional(),
  })
  .strict()

export type PedidoVoz = z.infer<typeof esquema_pedido_voz>
