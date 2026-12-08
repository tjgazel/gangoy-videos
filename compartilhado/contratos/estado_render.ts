// Contrato de GET /api/projetos/:id/estado-render (D7).
import * as z from 'zod'

export const esquema_estado_render = z
  .object({
    alias: z.string(),
    cenas: z.array(
      z
        .object({
          ordem: z.number(),
          imagem: z.boolean(),
          // D10 · mtimeMs de imagem.png (versão da prévia); null sem imagem.
          imagem_atualizada_em: z.number().nullable(),
          video: z.boolean(),
          // video-ken-burns · D-7 · URL de /api/midia com `?v=<mtime>`; null sem vídeo.
          video_url: z.string().nullable(),
          // episodio-editavel 1.4 · assinatura gravada difere da atual (arquivo presente e assinatura não nula).
          imagem_desatualizada: z.boolean(),
          video_desatualizado: z.boolean(),
        })
        .strict(),
    ),
    final: z
      .object({
        presente: z.boolean(),
        caminho: z.string().nullable(),
        tamanho_bytes: z.number().nullable(),
      })
      .strict(),
  })
  .strict()

export type EstadoRender = z.infer<typeof esquema_estado_render>
