// vozes-automaticas · 2.2 · Funções puras da checagem de voz (spec checagem-voz).
import { describe, expect, it, vi } from 'vitest'
import { avaliar_altura, avaliar_transcricao, montar_checagem } from '../../../backend/voz/checagem_voz'
import type { ItemChecagem } from '../../../compartilhado/contratos'

const FRASE = 'Hoje o dia amanheceu claro e eu fui andando'

describe('avaliar_transcricao', () => {
  it('voz clara no idioma certo: idioma e clareza ok', () => {
    const r = avaliar_transcricao(FRASE, { texto: FRASE, idioma: 'pt' }, 'pt')
    expect(r.idioma.estado).toBe('ok')
    expect(r.clareza.estado).toBe('ok')
    expect(r.clareza.valor).toBe(1)
  })

  it('ignora acento e pontuação na clareza', () => {
    const r = avaliar_transcricao(FRASE, { texto: 'Hoje, o dia amanheceu claro; e eu fui andando.', idioma: 'pt' }, 'pt')
    expect(r.clareza.estado).toBe('ok')
  })

  it('idioma trocado: alerta citando os dois idiomas', () => {
    const r = avaliar_transcricao(FRASE, { texto: FRASE, idioma: 'pt' }, 'en')
    expect(r.idioma.estado).toBe('alerta')
    expect(r.idioma.motivo).toContain('en')
    expect(r.idioma.motivo).toContain('pt')
  })

  it('sem idioma esperado: idioma não verificado', () => {
    const r = avaliar_transcricao(FRASE, { texto: FRASE, idioma: 'pt' }, null)
    expect(r.idioma.estado).toBe('nao_verificada')
    expect(r.clareza.estado).toBe('ok')
  })

  it('fala pouco clara (semelhança 0,80): alerta com o valor medido', () => {
    const r = avaliar_transcricao('um dois tres quatro cinco', { texto: 'um dois tres quatro seis', idioma: 'pt' }, 'pt')
    expect(r.clareza.estado).toBe('alerta')
    expect(r.clareza.valor).toBeCloseTo(0.8, 5)
    expect(r.clareza.motivo).toContain('0,80')
  })

  it('exatamente 0,90 é ok', () => {
    const dez = 'a b c d e f g h i j'
    const r = avaliar_transcricao(dez, { texto: 'a b c d e f g h i x', idioma: 'pt' }, 'pt')
    expect(r.clareza.valor).toBeCloseTo(0.9, 5)
    expect(r.clareza.estado).toBe('ok')
  })

  it('sem transcrição: os dois ficam não verificados', () => {
    const r = avaliar_transcricao(FRASE, null, 'pt')
    expect(r.idioma.estado).toBe('nao_verificada')
    expect(r.clareza.estado).toBe('nao_verificada')
  })
})

describe('avaliar_altura', () => {
  it('menino de 140 Hz: grave demais com o valor', () => {
    const r = avaliar_altura(140, 'masculino', 'crianca')
    expect(r.estado).toBe('alerta')
    expect(r.motivo).toContain('grave demais')
    expect(r.motivo).toContain('140')
    expect(r.valor).toBe(140)
  })

  it('limites da mulher adulta: 150 ok, 280 ok, 281 aguda demais', () => {
    expect(avaliar_altura(150, 'feminino', 'adulto').estado).toBe('ok')
    expect(avaliar_altura(280, 'feminino', 'adulto').estado).toBe('ok')
    const r = avaliar_altura(281, 'feminino', 'adulto')
    expect(r.estado).toBe('alerta')
    expect(r.motivo).toContain('aguda demais')
  })

  it('faixa etária não informada conta como adulto', () => {
    expect(avaliar_altura(190, 'masculino', null).estado).toBe('ok')
    expect(avaliar_altura(196, 'masculino', null).estado).toBe('alerta')
  })

  it('idosos têm faixa própria', () => {
    expect(avaliar_altura(190, 'masculino', 'idoso').estado).toBe('ok')
    expect(avaliar_altura(191, 'masculino', 'idoso').estado).toBe('alerta')
    expect(avaliar_altura(139, 'feminino', 'idoso').estado).toBe('alerta')
    expect(avaliar_altura(265, 'feminino', 'idoso').estado).toBe('ok')
  })

  it('sem gênero: não verificada', () => {
    expect(avaliar_altura(140, null, 'adulto').estado).toBe('nao_verificada')
  })

  it('sem F0 medido: não verificada', () => {
    expect(avaliar_altura(null, 'masculino', 'adulto').estado).toBe('nao_verificada')
  })
})

const ok: ItemChecagem = { estado: 'ok', valor: 1, motivo: null }
const alerta: ItemChecagem = { estado: 'alerta', valor: 1, motivo: 'x' }
const nv: ItemChecagem = { estado: 'nao_verificada', valor: null, motivo: 'y' }
const sem_ok = { ...ok, parecida_com: null }

describe('montar_checagem', () => {
  it('aprovada quando os quatro estão ok', () => {
    const c = montar_checagem({ idioma: ok, clareza: ok, altura: ok, semelhanca: sem_ok })
    expect(c.estado).toBe('aprovada')
    expect(Object.keys(c.itens).sort()).toEqual(['altura', 'clareza', 'idioma', 'semelhanca'])
  })

  it('alerta prevalece sobre não verificada', () => {
    const c = montar_checagem({ idioma: nv, clareza: ok, altura: alerta, semelhanca: sem_ok })
    expect(c.estado).toBe('alerta')
  })

  it('não verificada quando nenhum alerta e algum item não verificado', () => {
    const c = montar_checagem({ idioma: nv, clareza: nv, altura: ok, semelhanca: sem_ok })
    expect(c.estado).toBe('nao_verificada')
  })
})

// vozes-automaticas · 2.4 · checar_audio junta transcritor e medidor, sem nunca lançar.
import { checar_audio } from '../../../backend/voz/checagem_voz'
import type { Transcritor } from '../../../backend/voz/transcritor'
import type { MedidorVoz } from '../../../backend/voz/medidor_voz'

const MFCC38 = Array.from({ length: 38 }, () => 0)

function transcritor_falso(r: Awaited<ReturnType<Transcritor['transcrever_segmentos']>> | Error): Transcritor {
  return {
    transcrever: async () => ({ estado: 'ausente' }),
    transcrever_palavras: async () => ({ estado: 'ausente' }),
    transcrever_segmentos: async () => { if (r instanceof Error) throw r; return r },
  }
}
function medidor_falso(r: Awaited<ReturnType<MedidorVoz['medir']>>): MedidorVoz {
  return { medir: async () => r }
}
const fala_ok: { estado: 'ok'; texto: string; idioma: string; segmentos: [] } = { estado: 'ok', texto: FRASE, idioma: 'pt', segmentos: [] }
const medida_ok = { estado: 'ok', medidas: { f0_mediana_hz: 120, mfcc: MFCC38, duracao_s: 3 } } as const
const pedido = { wav: 'a.wav', texto: FRASE, idioma: 'pt', genero: 'masculino', faixa_etaria: 'adulto' } as const

describe('checar_audio', () => {
  it('tudo ok sem série: aprovada, semelhança ok sem comparação', async () => {
    const c = await checar_audio({ transcritor: transcritor_falso(fala_ok), medidor: medidor_falso(medida_ok) }, pedido)
    expect(c.estado).toBe('aprovada')
    expect(c.itens.semelhanca.estado).toBe('ok')
    expect(c.itens.semelhanca.parecida_com).toBeNull()
  })

  it('transcritor não instalado: idioma e clareza não verificados, sem erro', async () => {
    const c = await checar_audio(
      { transcritor: transcritor_falso({ estado: 'ausente' }), medidor: medidor_falso(medida_ok) }, pedido)
    expect(c.itens.idioma.estado).toBe('nao_verificada')
    expect(c.itens.clareza.estado).toBe('nao_verificada')
    expect(c.itens.altura.estado).toBe('ok')
    expect(c.estado).toBe('nao_verificada')
  })

  it('medidor com erro: altura e semelhança não verificadas', async () => {
    const c = await checar_audio(
      { transcritor: transcritor_falso(fala_ok), medidor: medidor_falso({ estado: 'erro', mensagem: 'x' }) },
      { ...pedido, projeto_id: 'p1' })
    expect(c.itens.altura.estado).toBe('nao_verificada')
    expect(c.itens.semelhanca.estado).toBe('nao_verificada')
    expect(c.itens.idioma.estado).toBe('ok')
  })

  it('altura em alerta chega ao estado geral', async () => {
    const m = medidor_falso({ estado: 'ok', medidas: { f0_mediana_hz: 140, mfcc: MFCC38, duracao_s: 3 } })
    const c = await checar_audio({ transcritor: transcritor_falso(fala_ok), medidor: m }, { ...pedido, faixa_etaria: 'crianca' })
    expect(c.itens.altura.estado).toBe('alerta')
    expect(c.estado).toBe('alerta')
  })

  it('nunca lança, mesmo se o transcritor lançar', async () => {
    const c = await checar_audio(
      { transcritor: transcritor_falso(new Error('boom')), medidor: medidor_falso(medida_ok) }, pedido)
    expect(c.itens.idioma.estado).toBe('nao_verificada')
  })
})

// vozes-automaticas · 2.3 · Semelhança de timbre (D3): cosseno depois do z-score pela referência.
import { avaliar_semelhanca, semelhanca_timbre } from '../../../backend/voz/checagem_voz'

const N = 38
const base = (k: number) => Array.from({ length: N }, (_, i) => Math.sin(i * k + 1))
const estat = { media: Array.from({ length: N }, () => 0), desvio: Array.from({ length: N }, () => 1) }

describe('semelhanca_timbre', () => {
  it('vozes iguais: 1; opostas: -1', () => {
    const a = base(0.7)
    expect(semelhanca_timbre(a, a, estat)).toBeCloseTo(1, 6)
    expect(semelhanca_timbre(a, a.map((v) => -v), estat)).toBeCloseTo(-1, 6)
  })

  it('padroniza pela referência: dimensão de desvio grande pesa menos', () => {
    const a = [10, 1], b = [-10, 1]
    const sem_padronizar = semelhanca_timbre(a, b, { media: [0, 0], desvio: [1, 1] })
    const padronizada = semelhanca_timbre(a, b, { media: [0, 0], desvio: [100, 1] })
    expect(padronizada).toBeGreaterThan(sem_padronizar)
  })

  it('desvio zero não gera NaN', () => {
    const r = semelhanca_timbre([1, 2], [1, 2], { media: [0, 0], desvio: [0, 0] })
    expect(Number.isFinite(r)).toBe(true)
  })
})

describe('avaliar_semelhanca', () => {
  const cand = base(0.7)
  const parecida = cand.map((v, i) => v + 0.2 * Math.cos(i))
  const outra = base(2.9)

  it('parecida com Rafael: alerta citando o nome e o valor', () => {
    const r = avaliar_semelhanca(cand, { vozes: [{ nome: 'Rafael', mfcc: parecida }, { nome: 'Outro', mfcc: outra }], estatistica: estat })
    expect(r.estado).toBe('alerta')
    expect(r.parecida_com).toBe('Rafael')
    expect(r.motivo).toContain('Rafael')
    expect(r.valor as number).toBeGreaterThanOrEqual(0.7)
  })

  it('só voz diferente: ok com o maior valor e sem nome', () => {
    const r = avaliar_semelhanca(cand, { vozes: [{ nome: 'Outro', mfcc: outra }], estatistica: estat })
    expect(r.estado).toBe('ok')
    expect(r.parecida_com).toBeNull()
  })

  it('sem vozes de referência em uso: ok sem comparação', () => {
    const r = avaliar_semelhanca(cand, { vozes: [], estatistica: estat })
    expect(r.estado).toBe('ok')
    expect(r.valor).toBeNull()
  })
})

describe('checar_audio com a série', () => {
  const refs = { vozes: [{ nome: 'Rafael', mfcc: MFCC38 }], estatistica: { media: MFCC38, desvio: MFCC38.map(() => 1) } }
  const medida = { estado: 'ok', medidas: { f0_mediana_hz: 120, mfcc: MFCC38.map((_, i) => Math.sin(i + 1)), duracao_s: 3 } } as const
  const deps = (r: typeof refs | null) => ({
    transcritor: transcritor_falso(fala_ok),
    medidor: medidor_falso(medida),
    referencias: async () => r,
  })

  it('arquivo de referência ausente: semelhança não verificada', async () => {
    const c = await checar_audio(deps(null), { ...pedido, projeto_id: 'p1' })
    expect(c.itens.semelhanca.estado).toBe('nao_verificada')
  })

  it('sem série: nem consulta as referências', async () => {
    const consulta = vi.fn(async () => refs)
    const c = await checar_audio({ ...deps(refs), referencias: consulta }, pedido)
    expect(consulta).not.toHaveBeenCalled()
    expect(c.itens.semelhanca.estado).toBe('ok')
  })

  it('com série e referências: compara', async () => {
    const c = await checar_audio(deps(refs), { ...pedido, projeto_id: 'p1' })
    expect(['ok', 'alerta']).toContain(c.itens.semelhanca.estado)
    expect(c.itens.semelhanca.valor).not.toBeNull()
  })
})

describe('checar_audio com altura alvo e timbres a evitar', () => {
  const mfcc = MFCC38.map((_, i) => Math.sin(i + 1))
  const estatistica = { media: MFCC38, desvio: MFCC38.map(() => 1) }
  const refs = { vozes: [{ nome: 'Rafael', mfcc: mfcc.map((x) => -x) }], estatistica }
  const deps = (f0: number) => ({
    transcritor: transcritor_falso(fala_ok),
    medidor: medidor_falso({ estado: 'ok', medidas: { f0_mediana_hz: f0, mfcc, duracao_s: 3 } }),
    referencias: async () => refs,
  })

  it('fora do alvo, dentro do gênero: alerta "aguda demais para o perfil"', async () => {
    const c = await checar_audio(deps(170), { ...pedido, faixa_f0: { min: 101, max: 143 } })
    expect(c.itens.altura.estado).toBe('alerta')
    expect(c.itens.altura.motivo).toContain('aguda demais para o perfil')
    expect(c.itens.altura.valor).toBe(170)
  })

  it('dentro do alvo: ok; sem alvo vale a faixa do gênero', async () => {
    expect((await checar_audio(deps(120), { ...pedido, faixa_f0: { min: 101, max: 143 } })).itens.altura.estado).toBe('ok')
    expect((await checar_audio(deps(170), pedido)).itens.altura.estado).toBe('ok')
  })

  it('parecida com o timbre a evitar: alerta citando o nome', async () => {
    const c = await checar_audio(deps(120), { ...pedido, projeto_id: 'p1', evitar: [{ nome: 'narrador de Canal X', mfcc }] })
    expect(c.itens.semelhanca.estado).toBe('alerta')
    expect(c.itens.semelhanca.parecida_com).toBe('narrador de Canal X')
    expect(c.itens.semelhanca.motivo).toContain('narrador de Canal X')
  })

  it('diferente dos timbres a evitar e da série: ok', async () => {
    const c = await checar_audio(deps(120), { ...pedido, projeto_id: 'p1', evitar: [{ nome: 'X', mfcc: mfcc.map((x) => -x) }] })
    expect(c.itens.semelhanca.estado).toBe('ok')
  })

  it('timbre a evitar sem medidas é ignorado', async () => {
    const c = await checar_audio(deps(120), { ...pedido, projeto_id: 'p1', evitar: [{ nome: 'X', mfcc: [] }] })
    expect(c.itens.semelhanca.estado).toBe('ok')
  })
})
