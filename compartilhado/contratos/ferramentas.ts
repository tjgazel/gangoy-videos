// permissao-na-origem · D2 · Resultado único da checagem de gravação das ferramentas no workspace.
import * as z from 'zod'

export const esquema_estado_gravacao = z.enum(['ok', 'falhou', 'nao_aplicavel'])

export const esquema_gravacao = z
  .object({
    estado: esquema_estado_gravacao,
    mensagem: z.string(),
    sugestao: z.string().optional(),
  })
  .strict()

export type Gravacao = z.infer<typeof esquema_gravacao>
