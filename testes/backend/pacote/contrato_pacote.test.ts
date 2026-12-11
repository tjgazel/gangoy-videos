// pacote-publicacao · 1.1 · Contrato do pacote: resposta da IA, corpo do PUT e resposta da descrição (zod).
import { describe, expect, it } from 'vitest'
import {
  pedido_atualizar_pacote_schema,
  resposta_descricao_schema,
  resposta_ia_pacote_schema,
} from '../../../compartilhado/contratos/pacote'

const titulos = () => ['Título número um', 'Título número dois', 'Título número três', 'Título número quatro', 'Título número cinco']
const ia = () => ({ titulos: titulos(), promessa: 'Você vai descobrir por que o rio sumiu.', capa: { conceito: 'Um rio seco ao amanhecer', texto: 'O RIO SUMIU', prompt: 'a dry riverbed at dawn, cinematic' } })

describe('resposta da IA do pacote', () => {
  it('aceita 5 títulos diferentes e os limites', () => {
    expect(resposta_ia_pacote_schema.safeParse(ia()).success).toBe(true)
  })
  it('recusa quantidade de títulos diferente de 5', () => {
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), titulos: titulos().slice(0, 3) }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), titulos: [...titulos(), 'Título número seis'] }).success).toBe(false)
  })
  it('recusa título repetido, curto ou longo', () => {
    const t = titulos()
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), titulos: [t[0], t[0], t[2], t[3], t[4]] }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), titulos: ['curto', t[1], t[2], t[3], t[4]] }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), titulos: ['x'.repeat(120), t[1], t[2], t[3], t[4]] }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), titulos: ['x'.repeat(70), t[1], t[2], t[3], t[4]] }).success).toBe(true)
  })
  it('limita promessa (200), conceito (300), texto (28) e prompt (600)', () => {
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), promessa: 'x'.repeat(201) }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), capa: { ...ia().capa, conceito: 'x'.repeat(301) } }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), capa: { ...ia().capa, texto: 'x'.repeat(29) } }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), capa: { ...ia().capa, prompt: 'x'.repeat(601) } }).success).toBe(false)
    expect(resposta_ia_pacote_schema.safeParse({ ...ia(), capa: { ...ia().capa, texto: 'x'.repeat(28) } }).success).toBe(true)
  })
})

describe('corpo do PUT do pacote', () => {
  it('aceita qualquer subconjunto, inclusive vazio, e titulo nulo', () => {
    expect(pedido_atualizar_pacote_schema.safeParse({}).success).toBe(true)
    expect(pedido_atualizar_pacote_schema.safeParse({ promessa: 'x' }).success).toBe(true)
    expect(pedido_atualizar_pacote_schema.safeParse({ titulo: null }).success).toBe(true)
  })
  it('recusa campo desconhecido', () => {
    expect(pedido_atualizar_pacote_schema.safeParse({ outro: 1 }).success).toBe(false)
  })
  it('limita título (100), texto da capa (28) e descrição (5.000)', () => {
    expect(pedido_atualizar_pacote_schema.safeParse({ titulo: 'x'.repeat(100) }).success).toBe(true)
    expect(pedido_atualizar_pacote_schema.safeParse({ titulo: 'x'.repeat(101) }).success).toBe(false)
    expect(pedido_atualizar_pacote_schema.safeParse({ capa_texto: 'x'.repeat(29) }).success).toBe(false)
    expect(pedido_atualizar_pacote_schema.safeParse({ descricao: 'x'.repeat(5000) }).success).toBe(true)
    expect(pedido_atualizar_pacote_schema.safeParse({ descricao: 'x'.repeat(5001) }).success).toBe(false)
  })
  it('limita a soma das tags a 500 contando as vírgulas', () => {
    // 10 tags de 49 caracteres = 490 + 9 vírgulas = 499; com 11 tags a soma passa de 500.
    const tag = 'a'.repeat(49)
    expect(pedido_atualizar_pacote_schema.safeParse({ tags: Array(10).fill(tag) }).success).toBe(true)
    expect(pedido_atualizar_pacote_schema.safeParse({ tags: Array(11).fill(tag) }).success).toBe(false)
  })
})

describe('resposta da descrição', () => {
  const base = { descricao: 'Texto da descrição.', tags: ['a', 'b', 'c', 'd', 'e'] }
  it('exige de 5 a 15 tags', () => {
    expect(resposta_descricao_schema.safeParse(base).success).toBe(true)
    expect(resposta_descricao_schema.safeParse({ ...base, tags: ['a', 'b', 'c', 'd'] }).success).toBe(false)
    expect(resposta_descricao_schema.safeParse({ ...base, tags: Array(16).fill('t') }).success).toBe(false)
    expect(resposta_descricao_schema.safeParse({ ...base, tags: Array(15).fill('t') }).success).toBe(true)
  })
  it('limita a descrição a 1.500 caracteres', () => {
    expect(resposta_descricao_schema.safeParse({ ...base, descricao: 'x'.repeat(1501) }).success).toBe(false)
  })
})
