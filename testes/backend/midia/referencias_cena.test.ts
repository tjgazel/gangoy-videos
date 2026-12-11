// referencias-visuais · 4.1 · Escolha pura das referências que a cena consulta.
import { describe, expect, it } from 'vitest'
import { escolher_referencias, MAX_REFERENCIAS, type FichaReferencia } from '../../../backend/midia/referencias_cena'

function ficha(id: string, nome: string, tipo: FichaReferencia['tipo'], aprovada = true): FichaReferencia {
  return { id, nome, tipo, referencia_assinatura: aprovada ? `ass_${id}` : null, referencia_aprovada_em: aprovada ? 100 : null }
}

const ana = ficha('f_ana', 'Ana', 'personagem')
const leo = ficha('f_leo', 'Léo', 'personagem')
const bia = ficha('f_bia', 'Bia', 'personagem')
const ovo = ficha('f_ovo', 'Ovo', 'objeto')
const cabana = ficha('f_cabana', 'Cabana', 'cenario')

describe('escolher_referencias', () => {
  it('o limite é 4', () => {
    expect(MAX_REFERENCIAS).toBe(4)
  })

  it('ordem: falante, outros personagens, cenário, objetos; passando de 4 o Ovo fica só no texto', () => {
    const r = escolher_referencias({ presentes: [leo, ana, bia, ovo], cenario: cabana, falante_id: 'f_ana' })
    expect(r.referencias.map((x) => x.nome)).toEqual(['Ana', 'Léo', 'Bia', 'Cabana'])
    expect(r.sem_referencia).toEqual([])
  })

  it('cada referência traz ficha_id, nome, tipo, assinatura e data da aprovação', () => {
    const r = escolher_referencias({ presentes: [ana], cenario: null, falante_id: null })
    expect(r.referencias).toEqual([{ ficha_id: 'f_ana', nome: 'Ana', tipo: 'personagem', assinatura: 'ass_f_ana', aprovada_em: 100 }])
  })

  it('ficha sem referência entra em sem_referencia e não nas imagens', () => {
    const r = escolher_referencias({ presentes: [ana, ficha('f_leo', 'Léo', 'personagem', false)], cenario: null, falante_id: null })
    expect(r.referencias.map((x) => x.nome)).toEqual(['Ana'])
    expect(r.sem_referencia).toEqual(['Léo'])
  })

  it('cenário sem referência também aparece em sem_referencia; sem cenário, nada', () => {
    const r = escolher_referencias({ presentes: [ana], cenario: ficha('f_c', 'Praia', 'cenario', false), falante_id: null })
    expect(r.sem_referencia).toEqual(['Praia'])
    expect(escolher_referencias({ presentes: [], cenario: null, falante_id: null })).toEqual({ referencias: [], sem_referencia: [] })
  })

  it('sem falante, personagens seguem a ordem recebida (criação) e objetos vêm depois do cenário', () => {
    const r = escolher_referencias({ presentes: [ovo, leo, ana], cenario: cabana, falante_id: null })
    expect(r.referencias.map((x) => x.nome)).toEqual(['Léo', 'Ana', 'Cabana', 'Ovo'])
  })
})
