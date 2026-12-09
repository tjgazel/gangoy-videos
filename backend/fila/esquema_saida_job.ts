// F0 · T-13 · Contrato de saída de job (C-11): o JSON que o Python embutido
// devolve ao fim do job — sucesso (com o vídeo gerado) ou falha estruturada
// (mensagem + sugestao, como no C-8). Objeto exato: campo desconhecido é
// desvio de contrato entre processos (D-1) e é rejeitado com o nome do campo.
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'

// Vocabulário fechado de códigos de falha (estável para testes, UI e o Python).
export const codigos_falha = [
  'gpu_sem_memoria',
  'ferramenta_ausente',
  'processo_caiu',
  'invalido',
] as const

export const saida_job_sucesso = z
  .object({
    ok: z.literal(true),
    saida: z.string().min(1), // caminho do vídeo gerado
    duracao_ms: z.number().int().min(0), // duração da execução, em ms
  })
  .strict()

export const saida_job_falha = z
  .object({
    ok: z.literal(false),
    erro: z
      .object({
        codigo: z.enum(codigos_falha),
        mensagem: z.string().min(1), // mensagem para o usuário, em pt-BR
        sugestao: z.string().min(1), // orientação de saída (C-8)
      })
      .strict(),
  })
  .strict()

export const saida_job_esquema = z.discriminatedUnion('ok', [saida_job_sucesso, saida_job_falha])

export type SaidaJob = z.infer<typeof saida_job_esquema>

export function validar_saida_job(json: unknown): ResultadoValidacao<SaidaJob> {
  return validar(saida_job_esquema, json)
}
