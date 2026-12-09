// Corpo opcional de POST /api/voz/:id (D3): só as cenas pedidas; ausente = todas.
// vozes-padrao · D8 · Sem voz paga, não há trava de custo: `confirmar_custo` (de um frontend
// antigo aberto) é aceito e descartado, sem rejeitar o corpo.
import * as z from 'zod'

export const esquema_pedido_voz = z
  .object({
    cenas: z.array(z.number().int().min(1)).min(1).optional(),
    confirmar_custo: z.unknown().optional(),
  })
  .strict()
  .transform(({ cenas }) => ({ cenas }))

export type PedidoVoz = z.input<typeof esquema_pedido_voz>
