// F0 · T-13 · Validação comum dos contratos (C-11): válido aceita e devolve
// o valor tipado; inválido rejeita com o caminho claro de cada problema —
// nunca "falhou" genérico (D-1: zod é o contrato entre processos).
import type * as z from 'zod'

export interface ProblemaContrato {
  campo: string
  mensagem: string
}

export type ValidacaoValida<T> = { valido: true; valor: T }
export type ValidacaoInvalida = { valido: false; problemas: ProblemaContrato[] }
export type ResultadoValidacao<T> = ValidacaoValida<T> | ValidacaoInvalida

// Caminho com pontos ('erro.sugestao'); problema na raiz vira '(raiz)'.
function campo_do(problemas: PropertyKey[]): string {
  return problemas.length > 0 ? problemas.join('.') : '(raiz)'
}

export function validar<T>(esquema: z.ZodType<T>, json: unknown): ResultadoValidacao<T> {
  const resultado = esquema.safeParse(json)
  if (resultado.success) {
    return { valido: true, valor: resultado.data }
  }
  return {
    valido: false,
    problemas: resultado.error.issues.map((i) => ({
      campo: campo_do(i.path),
      mensagem: i.message,
    })),
  }
}
