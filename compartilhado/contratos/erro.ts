// Contrato de erro das rotas da API (D7): { erro, sugestao? } mais campos
// opcionais de validação (problemas) e de lote (faltantes, interrompida_na_cena).
import * as z from 'zod'

// Mesmo formato de ProblemaContrato (backend/contratos/validar.ts).
export const esquema_problema = z
  .object({
    campo: z.string(),
    mensagem: z.string(),
  })
  .strict()

export const esquema_erro = z
  .object({
    erro: z.string(),
    sugestao: z.string().optional(),
    problemas: z.array(esquema_problema).optional(),
    faltantes: z.array(z.number()).optional(),
    interrompida_na_cena: z.number().optional(),
  })
  .strict()

export type Erro = z.infer<typeof esquema_erro>
