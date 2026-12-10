// narracao-primeiro · 4.3 · Ajustes do usuário: corte encaixado na palavra, limite de 1,5 s, descarte por voz mudada.
import { describe, expect, it } from 'vitest'
import { montar_linha_do_tempo, type CenaParaMontar } from '../../../backend/linha_do_tempo/montar_linha_do_tempo'
import { aplicar_ajustes, normalizar_patch } from '../../../backend/linha_do_tempo/ajustes_linha_do_tempo'
import { esquema_linha_do_tempo, type AjustesLinhaDoTempo } from '../../../compartilhado/contratos/linha_do_tempo'

const estilo = { fonte: 'Inter', cor_texto: '#fff', cor_destaque: '#ffd400', posicao: 'baixo' as const, max_palavras: 4 }

// Cena 1: fala 3,0 s, última palavra termina em 2,4 (0,6 s antes do corte em 3,4).
function cena(numero: number, duracao_s: number, ultimo_fim: number): CenaParaMontar {
  return {
    cena_id: `c${numero}`,
    numero,
    texto_falado: 'x',
    audio: {
      arquivo: `a${numero}.wav`,
      duracao_s,
      palavras: [
        { texto: 'um', inicio: 0.2, fim: 1 },
        { texto: 'dois', inicio: 1.2, fim: 1.9 },
        { texto: 'três', inicio: 2, fim: ultimo_fim },
      ],
    },
    imagem: null,
    video: null,
  }
}
const cenas = [cena(1, 3, 2.8), cena(2, 3, 2.8), cena(3, 2, 1.8)]
const base = montar_linha_do_tempo(cenas, { duracao_cena_s: 5, estilo_legenda: estilo })
const assin = { c1: 'v1', c2: 'v2', c3: 'v3' }
const ajuste = (desl: number, extra: Partial<AjustesLinhaDoTempo['cortes'][number]> = {}): AjustesLinhaDoTempo => ({
  cortes: [{ cena_a: 'c1', cena_b: 'c2', assinatura_a: 'v1', assinatura_b: 'v2', deslocamento_s: desl, ...extra }],
})
const cenas_de = (l: typeof base) => (l.trilhas.find((t) => t.tipo === 'cenas')!.itens as { inicio_s: number; fim_s: number }[])

describe('aplicar_ajustes', () => {
  it('corte -0,7 s encaixa na palavra a -0,6 s e a narração não muda', () => {
    // Corte original em 3,4; fala da cena 1 termina (palavra) em 2,8 → -0,6.
    const { linha } = aplicar_ajustes(base, ajuste(-0.7), assin)
    expect(esquema_linha_do_tempo.safeParse(linha).success).toBe(true)
    const c = cenas_de(linha)
    expect(c[0].fim_s).toBeCloseTo(2.8, 6)
    expect(c[1].inicio_s).toBeCloseTo(2.8, 6)
    expect(c[1].fim_s).toBeCloseTo(cenas_de(base)[1].fim_s, 6)
    expect(linha.trilhas.find((t) => t.tipo === 'narracao')).toEqual(base.trilhas.find((t) => t.tipo === 'narracao'))
    expect(linha.duracao_s).toBe(base.duracao_s)
  })

  it('o ajuste mantido volta com o deslocamento real encaixado', () => {
    const { ajustes } = aplicar_ajustes(base, ajuste(-0.7), assin)
    expect(ajustes.cortes).toHaveLength(1)
    expect(ajustes.cortes[0].deslocamento_s).toBeCloseTo(-0.6, 6)
  })

  it('sem palavra perto, usa o deslocamento pedido; respeita o limite de 1,5 s', () => {
    const { linha } = aplicar_ajustes(base, ajuste(5), assin)
    const c = cenas_de(linha)
    expect(c[1].inicio_s - cenas_de(base)[1].inicio_s).toBeLessThanOrEqual(1.5 + 1e-9)
    expect(c[0].fim_s).toBeLessThan(c[0].fim_s + 1) // sanidade
    const { linha: l2 } = aplicar_ajustes(base, ajuste(-9), assin)
    expect(cenas_de(base)[1].inicio_s - cenas_de(l2)[1].inicio_s).toBeLessThanOrEqual(1.5 + 1e-9)
  })

  it('descarta o ajuste quando a voz de uma das cenas mudou', () => {
    const { linha, ajustes } = aplicar_ajustes(base, ajuste(-0.7), { ...assin, c2: 'v2-nova' })
    expect(ajustes.cortes).toEqual([])
    expect(linha).toEqual(base)
  })

  it('descarta o ajuste de cena que saiu e aplica o override de estilo', () => {
    const r = aplicar_ajustes(base, { ...ajuste(-0.7, { cena_b: 'c9', assinatura_b: 'x' }), estilo_legenda: { cor_destaque: '#f00' } }, assin)
    expect(r.ajustes.cortes).toEqual([])
    expect(r.linha.estilo_legenda).toEqual({ ...estilo, cor_destaque: '#f00' })
  })
})

describe('normalizar_patch', () => {
  it('preenche assinaturas, substitui o corte do mesmo par e remove deslocamento 0', () => {
    const atual = ajuste(-0.3)
    const novo = normalizar_patch(atual, { cortes: [{ cena_a: 'c1', cena_b: 'c2', deslocamento_s: 0.5 }, { cena_a: 'c2', cena_b: 'c3', deslocamento_s: 0.2 }] }, assin)
    expect(novo.cortes).toEqual([
      { cena_a: 'c1', cena_b: 'c2', assinatura_a: 'v1', assinatura_b: 'v2', deslocamento_s: 0.5 },
      { cena_a: 'c2', cena_b: 'c3', assinatura_a: 'v2', assinatura_b: 'v3', deslocamento_s: 0.2 },
    ])
    const zerado = normalizar_patch(novo, { cortes: [{ cena_a: 'c1', cena_b: 'c2', deslocamento_s: 0 }] }, assin)
    expect(zerado.cortes.map((c) => c.cena_a)).toEqual(['c2'])
  })

  it('mescla o estilo e recusa cena desconhecida', () => {
    const r = normalizar_patch({ cortes: [], estilo_legenda: { fonte: 'A' } }, { estilo_legenda: { cor_texto: '#000' } }, assin)
    expect(r.estilo_legenda).toEqual({ fonte: 'A', cor_texto: '#000' })
    expect(() => normalizar_patch({ cortes: [] }, { cortes: [{ cena_a: 'c1', cena_b: 'c7', deslocamento_s: 0.1 }] }, assin)).toThrow(/cena/i)
  })
})
