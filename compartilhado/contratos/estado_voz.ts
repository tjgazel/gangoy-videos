// Contrato de GET /api/voz/:id/estado (D7). `status` é o do último job da cena.
import * as z from 'zod'
import { esquema_status_job } from './job'

export const esquema_estado_voz = z
  .object({
    alias: z.string(),
    cenas: z.array(
      z
        .object({
          ordem: z.number(),
          status: esquema_status_job.nullable(),
          audio: z.boolean(),
          atualizado_em: z.string().nullable(), // mtime ISO do audio.wav
          desatualizada: z.boolean(), // episodio-editavel 1.4 · assinatura da voz gravada difere da atual
        })
        .strict(),
    ),
  })
  .strict()

export type EstadoVoz = z.infer<typeof esquema_estado_voz>
