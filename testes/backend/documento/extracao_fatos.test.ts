// resumo-fiel-documento · 2.2 · Extração de fatos por lote de páginas (prompt, validação e nova tentativa).
import { describe, expect, it } from 'vitest'
import {
  montar_prompt_fatos, prompt_nova_tentativa_fatos, validar_lote_fatos,
} from '../../../backend/documento/extracao_fatos'

const projeto = { titulo: 'A Ilha', descricao: 'Tom leve.' }
const elenco = [{ nome: 'Ana', descricao_visual: 'Mulher de 30 anos' }]
const paginas = [
  { pagina: 3, paragrafos: ['Ana chegou à ilha.', 'O barco afundou.'] },
  { pagina: 4, paragrafos: ['Ana encontrou um mapa.'] },
  { pagina: 5, paragrafos: ['A tempestade passou.'] },
]

function lote_correto(): Record<string, unknown> {
  return {
    ok: true,
    resumo: 'Ana chega à ilha e encontra um mapa.',
    personagens: [],
    fatos: [
      { texto: 'Ana chegou à ilha.', pagina: 3, importancia: 'essencial', personagens: ['Ana'] },
      { texto: 'Ana encontrou um mapa.', pagina: 4, importancia: 'relevante' },
      { texto: 'A tempestade passou.', pagina: 5, importancia: 'detalhe', personagens: [] },
    ],
  }
}

describe('montar_prompt_fatos', () => {
  const prompt = montar_prompt_fatos(projeto, elenco, '', paginas, 'Mais curto')

  it('marca cada parágrafo com a página', () => {
    expect(prompt).toContain('[p. 3] Ana chegou à ilha.')
    expect(prompt).toContain('[p. 3] O barco afundou.')
    expect(prompt).toContain('[p. 4] Ana encontrou um mapa.')
  })

  it('cita as páginas do lote, as importâncias e a regra de não inventar', () => {
    expect(prompt).toContain('3, 4, 5')
    for (const i of ['essencial', 'relevante', 'detalhe']) expect(prompt).toContain(`"${i}"`)
    expect(prompt).toMatch(/sem inventar nomes, números, datas/)
    expect(prompt).toContain('Responda SOMENTE com JSON válido')
    expect(prompt).toContain('Instrução extra do usuário: Tom leve.')
    expect(prompt).toContain('Ajuste pedido pelo usuário: Mais curto')
    expect(prompt).toContain('Ana — Mulher de 30 anos')
  })
})

describe('validar_lote_fatos', () => {
  it('aceita um lote correto e completa personagens ausentes com []', () => {
    const r = validar_lote_fatos(lote_correto(), [3, 4, 5])
    expect('valor' in r).toBe(true)
    if (!('valor' in r)) return
    expect(r.valor.fatos).toHaveLength(3)
    expect(r.valor.fatos[1].personagens).toEqual([])
    expect(r.valor.resumo).toBe('Ana chega à ilha e encontra um mapa.')
  })

  it('recusa página fora do lote citando a página', () => {
    const json = lote_correto()
    ;(json.fatos as Array<{ pagina: number }>)[1].pagina = 9
    const r = validar_lote_fatos(json, [3, 4, 5])
    expect('erros' in r).toBe(true)
    if (!('erros' in r)) return
    expect(r.erros.join('; ')).toContain('fato 2: página 9 fora do lote (páginas 3, 4, 5)')
  })

  it('recusa importância fora da lista', () => {
    const json = lote_correto()
    ;(json.fatos as Array<{ importancia: string }>)[0].importancia = 'media'
    const r = validar_lote_fatos(json, [3, 4, 5])
    expect('erros' in r).toBe(true)
    if (!('erros' in r)) return
    expect(r.erros.join('; ')).toMatch(/fato 1: .*importancia/)
  })

  it('recusa ok falso, resumo vazio, fatos vazio, fato sem texto e personagem inválido', () => {
    const casos: Array<[Record<string, unknown>, RegExp]> = [
      [{ ...lote_correto(), ok: false }, /ok/],
      [{ ...lote_correto(), resumo: '  ' }, /resumo/],
      [{ ...lote_correto(), fatos: [] }, /fatos/],
      [{ ...lote_correto(), fatos: [{ texto: '', pagina: 3, importancia: 'detalhe' }] }, /fato 1: .*texto/],
      [{ ...lote_correto(), personagens: [{ nome: 'Bia' }] }, /personagens/],
    ]
    for (const [json, msg] of casos) {
      const r = validar_lote_fatos(json, [3, 4, 5])
      expect('erros' in r).toBe(true)
      if ('erros' in r) expect(r.erros.join('; ')).toMatch(msg)
    }
  })
})

describe('prompt_nova_tentativa_fatos', () => {
  it('acrescenta os erros e o pedido de correção', () => {
    const novo = prompt_nova_tentativa_fatos('PROMPT', ['fato 2: página 9 fora do lote (páginas 3, 4, 5)'])
    expect(novo.startsWith('PROMPT')).toBe(true)
    expect(novo).toContain('A resposta anterior foi recusada por: fato 2: página 9 fora do lote (páginas 3, 4, 5).')
    expect(novo).toContain('Corrija e devolva o JSON completo.')
  })
})
