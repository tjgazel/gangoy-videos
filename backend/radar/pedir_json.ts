// descobrir-canais · 4.1 · Pedido de texto ao Ollama com JSON validado pelo zod (jobs `gerar_termos`
// e `avaliar_nicho`). Até 2 pedidos: o segundo repete o prompt com o motivo da recusa. Erro de rede
// conta como resposta inválida, mas o cancelamento propaga.
import type * as z from 'zod'
import { conteudo_json } from '../referencias/job_estudar_video'
import { calcular_num_ctx, construir_pedido_chat, type PedidoChatOllama } from '../ollama/servico_ollama'

export type ChatTexto = (pedido: PedidoChatOllama, signal?: AbortSignal) => Promise<unknown>

const descrever = (erro: z.ZodError): string =>
  erro.issues.map((i) => `${i.path.join('.') || 'resposta'}: ${i.message}`).join('; ')

// null quando as duas tentativas falharam (quem chama monta o erro em pt-BR).
export async function pedir_json_validado<T>(o: {
  chat: ChatTexto
  modelo: string
  prompt: string
  esquema: z.ZodType<T>
  signal: AbortSignal
}): Promise<T | null> {
  let prompt = o.prompt
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    o.signal.throwIfAborted()
    const pedido = construir_pedido_chat(o.modelo, [{ role: 'user', content: prompt }], {
      formato_json: true, num_ctx: calcular_num_ctx(prompt.length),
    })
    let motivo = 'a resposta não era um objeto JSON'
    try {
      const obj = conteudo_json(await o.chat(pedido, o.signal))
      if (obj) {
        const r = o.esquema.safeParse(obj)
        if (r.success) return r.data
        motivo = descrever(r.error)
      }
    } catch (erro) {
      if (o.signal.aborted) throw erro
    }
    prompt = `${o.prompt}\n\nSua resposta anterior foi recusada (${motivo}). Corrija e responda SOMENTE com o objeto JSON pedido.`
  }
  return null
}
