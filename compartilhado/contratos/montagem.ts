// voz-e-montagem-na-tela · D13 · Contrato de GET /api/projetos/:id/montagem.
import * as z from 'zod'

export const esquema_cena_montagem = z
  .object({
    ordem: z.number(),
    video: z.boolean(),
    // Duração do video.mp4 pela sonda (cache); sem sonda cai na `duracao_cena_s`; null sem vídeo.
    duracao_s: z.number().nullable(),
    audio: z.boolean(),
    audio_exigido: z.boolean(),
    // `/api/midia/<id>/cena_N/imagem.png`; null sem imagem.
    miniatura: z.string().nullable(),
  })
  .strict()

// episodio-editavel · 4.6 · URLs (`/api/midia/<id>/<arquivo>`) dos arquivos ao lado do final; null se não existem.
export const esquema_arquivos_final = z
  .object({
    legenda_srt: z.string().nullable(),
    legenda_vtt: z.string().nullable(),
    audio: z.string().nullable(),
  })
  .strict()

export const esquema_final_montagem = z
  .object({
    presente: z.boolean(),
    caminho: z.string().nullable(),
    url: z.string().nullable(),
    duracao_s: z.number().nullable(),
    tamanho_bytes: z.number().nullable(),
    criado_em: z.string().nullable(),
    // narracao-primeiro · 6.6 · Loudness integrada medida na exportação (LUFS); null em finais antigos.
    lufs: z.number().nullable().optional(),
    desatualizado: z.boolean(),
    arquivos: esquema_arquivos_final,
  })
  .strict()

// episodios-e-documento · D8 · Estado do final de um episódio (`url` aponta o arquivo do episódio).
export const esquema_episodio_montagem = z
  .object({
    numero: z.number(),
    titulo: z.string(),
    cenas: z.number(),
    duracao_s: z.number(),
    final: z
      .object({
        url: z.string(),
        existe: z.boolean(),
        desatualizado: z.boolean(),
        lufs: z.number().nullable().optional(),
        arquivos: esquema_arquivos_final,
      })
      .strict(),
  })
  .strict()

export const esquema_montagem = z
  .object({
    cenas: z.array(esquema_cena_montagem),
    // Episódio 1 / arquivo único (compatível com os clientes antigos).
    final: esquema_final_montagem,
    episodios: z.array(esquema_episodio_montagem),
  })
  .strict()

export const esquema_pedido_exportar = z.object({ episodio: z.number().int().min(1).optional() }).strict()

export type CenaMontagemEstado = z.infer<typeof esquema_cena_montagem>
export type FinalMontagem = z.infer<typeof esquema_final_montagem>
export type EpisodioMontagem = z.infer<typeof esquema_episodio_montagem>
export type EstadoMontagem = z.infer<typeof esquema_montagem>
