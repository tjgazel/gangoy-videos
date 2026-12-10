// Contrato de Job (D7): espelha `Job` de backend/fila/fila_jobs.ts.
import * as z from 'zod'

export const esquema_status_job = z.enum(['pendente', 'executando', 'concluido', 'erro', 'interrompido'])

export const esquema_job = z
  .object({
    id: z.string(),
    nome: z.string(),
    gpu: z.string().nullable(),
    prioridade: z.enum(['interativo', 'batch']),
    status: esquema_status_job,
    mensagem: z.string().nullable(),
    sugestao: z.string().nullable(),
    referencia: z.string().nullable(),
    // executor-jobs · migration 009
    progresso: z.number().int().min(0).max(100),
    etapa: z.string().nullable(),
    projeto_id: z.string().nullable(),
    cancelado_em: z.number().nullable(),
    finalizado_em: z.number().nullable(),
    // kits-e-motores · D7 · migration 002
    iniciado_em: z.number().nullable(),
    parametros: z.string().nullable(),
    // A API devolve a linha inteira (SELECT *); `criado_em` não consta na interface `Job`.
    criado_em: z.number(),
  })
  .strict()

export type JobResposta = z.infer<typeof esquema_job>

// Resposta das rotas assíncronas (202): os jobs enfileirados e sua referência de correlação.
export const esquema_jobs_enfileirados = z
  .object({
    jobs: z.array(z.object({ id: z.string(), referencia: z.string() }).strict()),
  })
  .strict()

export type JobsEnfileirados = z.infer<typeof esquema_jobs_enfileirados>
