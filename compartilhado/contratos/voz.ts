// Corpo opcional de POST /api/voz/:id (D3): só as cenas pedidas; ausente = todas.
// voz-provedores · 1.9 · `confirmar_custo` aceita o gate de custo (D7): projetos 'nuvem' com
// vozes ElevenLabs só enfileiram jobs pagos depois de confirmação explícita no corpo.
import * as z from 'zod'

export const esquema_pedido_voz = z
  .object({
    cenas: z.array(z.number().int().min(1)).min(1).optional(),
    confirmar_custo: z.boolean().optional(),
  })
  .strict()

export type PedidoVoz = z.infer<typeof esquema_pedido_voz>
