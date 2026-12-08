// Contratos de /api/movimento (movimento-real-comfyui · D11): pacotes de pesos de movimento.
import * as z from 'zod'

export const esquema_estado_pacote = z.enum(['instalado', 'parcial', 'ausente', 'baixando'])
export const esquema_estado_arquivo_pacote = z.enum(['instalado', 'ausente', 'baixando'])

export const esquema_arquivo_pacote = z
  .object({
    id: z.string(),
    nome: z.string(),
    tamanho_bytes: z.number(),
    estado: esquema_estado_arquivo_pacote,
  })
  .strict()

export const esquema_pacote_movimento = z
  .object({
    id: z.enum(['ltx', 'wan']),
    nome: z.string(),
    estado: esquema_estado_pacote,
    tamanho_bytes: z.number(),
    faltam_bytes: z.number(),
    vram_min_gb: z.number(),
    arquivos: z.array(esquema_arquivo_pacote),
  })
  .strict()

export const esquema_lista_pacotes_movimento = z
  .object({ pacotes: z.array(esquema_pacote_movimento) })
  .strict()

export const esquema_resposta_instalar_pacote = z
  .object({ id: z.enum(['ltx', 'wan']), estado: z.enum(['instalado', 'baixando']) })
  .strict()

export type EstadoPacoteApi = z.infer<typeof esquema_estado_pacote>
export type ArquivoPacoteApi = z.infer<typeof esquema_arquivo_pacote>
export type PacoteMovimentoApi = z.infer<typeof esquema_pacote_movimento>
export type ListaPacotesMovimento = z.infer<typeof esquema_lista_pacotes_movimento>
export type RespostaInstalarPacote = z.infer<typeof esquema_resposta_instalar_pacote>
