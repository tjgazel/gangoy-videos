// Contratos dos kits de modelos (/api/kits, kits-e-motores · D1/D3): estado de instalação dos
// arquivos e nós e o evento SSE `modelo_progresso`.
import * as z from 'zod'

export const esquema_estado_modelo = z.enum(['instalado', 'ausente', 'baixando'])

export const esquema_fase_modelo = z.enum(['baixando', 'verificando', 'concluido', 'erro'])

export const esquema_modelo_progresso = z
  .object({
    id: z.string(),
    fase: esquema_fase_modelo,
    bytes: z.number().optional(),
    total: z.number().optional(),
    erro: z.string().optional(),
    sugestao: z.string().optional(),
    // kits-e-motores · 3.7 · No `concluido` de um kit com nó: instância do ComfyUI de fora a reiniciar à mão.
    aviso: z.string().optional(),
  })
  .strict()

export const esquema_resposta_instalar_modelo = z
  .object({ id: z.string(), estado: z.enum(['instalado', 'baixando']) })
  .strict()

// kits-e-motores · 1.2 (D1/D3): kits do catálogo com estado derivado dos arquivos e nós.
export const esquema_arquivo_kit = z
  .object({ id: z.string(), nome: z.string(), tamanho_bytes: z.number(), estado: esquema_estado_modelo })
  .strict()

export const esquema_no_kit = z.object({ nome: z.string(), estado: z.enum(['instalado', 'ausente']) }).strict()

export const esquema_estado_kit = z.enum(['instalado', 'parcial', 'ausente', 'baixando'])

export const esquema_kit = z
  .object({
    id: z.string(),
    nome: z.string(),
    descricao: z.string(),
    arquivos: z.array(esquema_arquivo_kit),
    nos: z.array(esquema_no_kit),
    tamanho_total: z.number(),
    faltam_bytes: z.number(),
    visuais: z.array(z.string()),
    estado: esquema_estado_kit,
  })
  .strict()

export const esquema_lista_kits = z.object({ kits: z.array(esquema_kit) }).strict()

export type ModeloProgresso = z.infer<typeof esquema_modelo_progresso>
export type RespostaInstalarModelo = z.infer<typeof esquema_resposta_instalar_modelo>
export type ArquivoKit = z.infer<typeof esquema_arquivo_kit>
export type NoKit = z.infer<typeof esquema_no_kit>
export type EstadoKit = z.infer<typeof esquema_estado_kit>
export type KitComEstado = z.infer<typeof esquema_kit>
export type ListaKits = z.infer<typeof esquema_lista_kits>
