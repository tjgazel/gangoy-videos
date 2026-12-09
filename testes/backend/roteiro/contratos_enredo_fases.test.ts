// episodios-e-documento · 4.1 · Contratos da fase 1 (plano) e da fase 2 (episódio) e `num_ctx` (D7).
import { describe, expect, it } from 'vitest'
import { esquema_plano, esquema_episodio } from '../../../backend/roteiro/esquema_enredo'
import { construir_pedido_chat, calcular_num_ctx } from '../../../backend/ollama/servico_ollama'

const episodio = { titulo: 'Episódio', resumo: 'Resumo do episódio.', momentos: ['Início.', 'Fim.'] }

function plano(episodios: unknown[], raiz: Record<string, unknown> = {}) {
  return { ok: true, enredo: 'Texto.', episodios, ...raiz }
}

describe('esquema_plano', () => {
  it('rejeita plano com 0 episódios', () => {
    expect(esquema_plano.safeParse(plano([])).success).toBe(false)
  })

  it('rejeita plano com 21 episódios', () => {
    const episodios = Array.from({ length: 21 }, () => episodio)
    expect(esquema_plano.safeParse(plano(episodios)).success).toBe(false)
  })

  it('aceita plano válido com 1 episódio e personagens padrão []', () => {
    const r = esquema_plano.safeParse(plano([episodio]))
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.personagens).toEqual([])
  })

  it('aceita plano com 20 episódios', () => {
    const episodios = Array.from({ length: 20 }, () => episodio)
    expect(esquema_plano.safeParse(plano(episodios)).success).toBe(true)
  })

  it('rejeita campo desconhecido na raiz e dentro de episódio (strict)', () => {
    expect(esquema_plano.safeParse(plano([episodio], { extra: 1 })).success).toBe(false)
    expect(esquema_plano.safeParse(plano([{ ...episodio, numero: 1 }])).success).toBe(false)
  })

  it('rejeita título ou resumo vazios', () => {
    expect(esquema_plano.safeParse(plano([{ titulo: '', resumo: 'x' }])).success).toBe(false)
    expect(esquema_plano.safeParse(plano([{ titulo: 'x', resumo: '' }])).success).toBe(false)
  })
})

describe('esquema_episodio', () => {
  const cena = { ordem: 1, descricao: 'Cena 1', texto_fala: 'Fala.', falante: 'narrador', duracao_s: 4, prompt_visual: 'a quiet scene' }

  it('aceita episódio com ao menos uma cena', () => {
    expect(esquema_episodio.safeParse({ ok: true, cenas: [cena] }).success).toBe(true)
  })

  it('recusa cena sem prompt_visual e aceita os quatro campos bilíngues', () => {
    expect(esquema_episodio.safeParse({ ok: true, cenas: [{ ...cena, prompt_visual: undefined }] }).success).toBe(false)
    const completa = {
      ...cena,
      prompt_visual: 'girl on a beach',
      prompt_visual_pt: 'menina na praia',
      prompt_movimento: 'waves move, slow pan',
      prompt_movimento_pt: 'ondas se movem, giro lento',
    }
    expect(esquema_episodio.safeParse({ ok: true, cenas: [completa] }).success).toBe(true)
  })

  it('rejeita episódio sem cenas', () => {
    expect(esquema_episodio.safeParse({ ok: true, cenas: [] }).success).toBe(false)
  })

  it('rejeita campo desconhecido (strict)', () => {
    expect(esquema_episodio.safeParse({ ok: true, cenas: [cena], extra: 1 }).success).toBe(false)
  })
})

describe('construir_pedido_chat com num_ctx', () => {
  const mensagens = [{ role: 'user' as const, content: 'oi' }]

  it('sem num_ctx não tem a chave options', () => {
    const pedido = construir_pedido_chat('m', mensagens)
    expect(pedido).not.toHaveProperty('options')
  })

  it('com num_ctx manda options.num_ctx', () => {
    const pedido = construir_pedido_chat('m', mensagens, { num_ctx: 24576 })
    expect(pedido.options).toEqual({ num_ctx: 24576 })
  })
})

describe('calcular_num_ctx', () => {
  // Reserva 8.192 tokens para a resposta (limite de saída do modelo): 8192 + 60000/3 = 28192 → 28672.
  it('calcula 60000 caracteres como 28672', () => {
    expect(calcular_num_ctx(60000)).toBe(28672)
  })

  it('prompt de lote (~17.500 caracteres) deixa pelo menos 8.192 tokens para a resposta', () => {
    expect(calcular_num_ctx(17_500) - Math.ceil(17_500 / 3)).toBeGreaterThanOrEqual(8192)
  })

  it('respeita o teto de 32768', () => {
    expect(calcular_num_ctx(10_000_000)).toBe(32768)
  })

  it('arredonda para cima ao múltiplo de 1024', () => {
    expect(calcular_num_ctx(0) % 1024).toBe(0)
    expect(calcular_num_ctx(0)).toBe(8192)
  })
})

describe('chamar_ollama_json · resposta cortada', () => {
  it('done_reason "length" vira erro dizendo que a resposta foi cortada', async () => {
    const { chamar_ollama_json } = await import('../../../backend/roteiro/enredo')
    const chat = async () => ({ message: { role: 'assistant', content: '{"ok": true, "resumo": "No princ' }, done_reason: 'length' })
    const pedido = construir_pedido_chat('m', [{ role: 'user', content: 'x' }])
    await expect(chamar_ollama_json(chat, pedido, undefined)).rejects.toThrow(/cortada/)
  })
})
