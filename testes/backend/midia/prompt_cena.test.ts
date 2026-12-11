// imagem-real-por-cena · 4.1 · Montador puro do prompt de cena (D4–D7).
import { describe, expect, it } from 'vitest'
import { montar_prompt_cena, seed_de_hex, type PersonagemPrompt } from '../../../backend/midia/prompt_cena'
import { computar_seed_cena } from '../../../backend/roteiro/enredo'
import { VISUAIS } from '../../../backend/modelos/visuais'

const ana: PersonagemPrompt = {
  nome: 'Ana',
  descricao_visual: 'mulher ruiva de jaqueta verde',
  descricao_visual_en: 'red-haired woman, green jacket',
  seed: 'a'.repeat(16) + '1',
  criado_em: 1,
}
const beto: PersonagemPrompt = {
  nome: 'Beto',
  descricao_visual: 'homem alto de barba',
  descricao_visual_en: 'tall man with a beard',
  seed: 'b'.repeat(16) + '2',
  criado_em: 2,
}

function cena(descricao: string, extra: Record<string, unknown> = {}) {
  return { projeto_id: 'p1', ordem: 1, descricao, seed: 'c'.repeat(20), ...extra }
}

describe('prompt_cena', () => {
  it('inclui nome e ficha em inglês de quem aparece, sem a ficha do ausente', () => {
    const r = montar_prompt_cena({ cena: cena('Ana caminha na praia'), personagens: [ana, beto], resolucao: '720p' })
    expect(r.positivo).toContain('Ana')
    expect(r.positivo).toContain('red-haired woman, green jacket')
    expect(r.positivo).not.toContain('tall man with a beard')
    expect(r.presentes).toEqual(['Ana'])
  })

  it('casa palavra inteira: "banana" não traz Ana', () => {
    const r = montar_prompt_cena({ cena: cena('uma banana na mesa'), personagens: [ana], resolucao: '720p' })
    expect(r.presentes).toEqual([])
    expect(r.positivo).not.toContain('red-haired woman')
  })

  it('falante define o personagem principal (seed)', () => {
    const r = montar_prompt_cena({
      cena: cena('Ana e Beto conversam', { falante: 'Beto' }),
      personagens: [ana, beto],
      resolucao: '720p',
    })
    expect(r.presentes).toEqual(['Ana', 'Beto'])
    expect(r.seed).toBe(seed_de_hex(beto.seed))
  })

  it('seed é determinística, inteira e igual à do personagem', () => {
    const e = { cena: cena('Ana corre'), personagens: [ana], resolucao: '720p' as const }
    const a = montar_prompt_cena(e)
    const b = montar_prompt_cena(e)
    expect(a.seed).toBe(b.seed)
    expect(Number.isSafeInteger(a.seed)).toBe(true)
    expect(a.seed).toBe(seed_de_hex(ana.seed))
  })

  it('sem personagem usa a seed da cena; sem seed, a derivada do projeto', () => {
    const r = montar_prompt_cena({ cena: cena('paisagem vazia'), personagens: [ana], resolucao: '720p' })
    expect(r.seed).toBe(seed_de_hex('c'.repeat(20)))
    const s = montar_prompt_cena({ cena: cena('paisagem', { seed: null }), personagens: [], resolucao: '720p' })
    expect(s.seed).toBe(seed_de_hex(computar_seed_cena('p1', 1)))
  })

  // kits-e-motores · 5.1 · O FLUX.2 klein gera na resolução do projeto (latente em múltiplos de 16).
  it('720p gera 1280x720 e 1080p gera 1920x1088', () => {
    const r720 = montar_prompt_cena({ cena: cena('x'), personagens: [], resolucao: '720p' })
    expect([r720.largura, r720.altura]).toEqual([1280, 720])
    const r1080 = montar_prompt_cena({ cena: cena('x'), personagens: [], resolucao: '1080p' })
    expect([r1080.largura, r1080.altura]).toEqual([1920, 1088])
  })

  it('negativo não vazio e positivo até 1200 caracteres', () => {
    const longo: PersonagemPrompt = { ...ana, descricao_visual_en: 'detail '.repeat(300) }
    const r = montar_prompt_cena({ cena: cena('Ana e Beto'), personagens: [longo, beto], resolucao: '720p' })
    expect(r.negativo.length).toBeGreaterThan(0)
    expect(r.positivo.length).toBeLessThanOrEqual(1200)
  })

  // kits-e-motores · 4.8 · sem LoRA: a saída do prompt não traz `lora`.
  it('a saída não traz lora', () => {
    const r = montar_prompt_cena({ cena: cena('x'), personagens: [], resolucao: '720p' })
    expect(r).not.toHaveProperty('lora')
  })

  // projetos-e-cast · 3.2b · prompt_visual (inglês, vindo do modelo) é a base do positivo.
  it('usa prompt_visual como base quando existe', () => {
    const r = montar_prompt_cena({
      cena: cena('Ana caminha na praia', { prompt_visual: 'woman walking on a beach, golden hour, wide shot' }),
      personagens: [ana],
      resolucao: '720p',
    })
    expect(r.positivo.startsWith('woman walking on a beach, golden hour, wide shot.')).toBe(true)
    expect(r.positivo).not.toContain('Ana caminha na praia')
    expect(r.presentes).toEqual(['Ana'])
  })

  it('Sem fallback para a descrição: prompt_visual vazio não usa a descrição em português', () => {
    for (const prompt_visual of [null, undefined, '  ']) {
      const r = montar_prompt_cena({
        cena: cena('Lia corre na praia', { prompt_visual }),
        personagens: [],
        resolucao: '720p',
      })
      expect(r.positivo).not.toContain('Lia corre na praia')
      expect(r.positivo).toContain('cinematic still')
    }
  })

  it('Ficha visual entra no prompt: usa descricao_visual_en e ignora a ficha em português', () => {
    const ruiva: PersonagemPrompt = {
      nome: 'Ana',
      descricao_visual: 'cabelo ruivo',
      descricao_visual_en: 'red hair, green coat',
      seed: 'a'.repeat(16) + '1',
      criado_em: 1,
    }
    const r = montar_prompt_cena({ cena: cena('Ana corre'), personagens: [ruiva], resolucao: '720p' })
    expect(r.positivo).toContain('Ana')
    expect(r.positivo).toContain('red hair, green coat')
    expect(r.positivo).not.toContain('cabelo ruivo')
  })

  it('Ficha terminada em ponto não duplica a pontuação', () => {
    const ana: PersonagemPrompt = { nome: 'Ana', descricao_visual: '', descricao_visual_en: 'Girl with red hair.', seed: 'a'.repeat(16) + '1', criado_em: 1 }
    const r = montar_prompt_cena({ cena: cena('Ana corre'), personagens: [ana], resolucao: '720p' })
    expect(r.positivo).toContain('Ana: Girl with red hair')
    expect(r.positivo).not.toContain('..')
  })

  it('Ficha sem descricao_visual_en (nula ou vazia) fica de fora do positivo', () => {
    for (const descricao_visual_en of [null, undefined, '   ']) {
      const sem: PersonagemPrompt = { ...ana, descricao_visual_en }
      const r = montar_prompt_cena({ cena: cena('Ana corre', { prompt_visual: 'woman running' }), personagens: [sem], resolucao: '720p' })
      expect(r.positivo).not.toContain('Ana:')
      expect(r.positivo).not.toContain('mulher ruiva')
      expect(r.presentes).toEqual(['Ana'])
    }
  })

  // kits-e-motores · 2.2 · o positivo termina com o texto de estilo do visual do projeto.
  it('Estilo do visual: o positivo termina com o estilo_prompt do visual', () => {
    const desenho = VISUAIS.find((v) => v.id === 'desenho_2d')!
    const r = montar_prompt_cena({
      cena: cena('paisagem', { prompt_visual: 'girl on the beach' }),
      personagens: [],
      estilo_visual: desenho.estilo_prompt,
      resolucao: '720p',
    })
    expect(r.positivo).toContain('girl on the beach')
    expect(r.positivo.endsWith(desenho.estilo_prompt)).toBe(true)
  })

  it('Sem visual: o positivo não ganha texto de estilo', () => {
    const base = {
      cena: cena('Ana corre', { prompt_visual: 'woman running' }),
      personagens: [ana],
      resolucao: '720p' as const,
    }
    const sem = montar_prompt_cena({ ...base, estilo_visual: null })
    expect(sem.positivo).toBe(montar_prompt_cena(base).positivo)
    for (const v of VISUAIS) expect(sem.positivo).not.toContain(v.estilo_prompt)
  })

  // roteiro-e-objetos · 1.5 · fichas de objeto e cenário (D5).
  it('Objeto e cenário no prompt: ordem personagem, objeto, cenário; negativo com floating objects', () => {
    const leo: PersonagemPrompt = { nome: 'Léo', descricao_visual: '', descricao_visual_en: 'small boy, blue cap', seed: 'd'.repeat(16) + '3', criado_em: 1, tipo: 'personagem' }
    const ovo: PersonagemPrompt = { nome: 'Ovo', descricao_visual: '', descricao_visual_en: 'big speckled egg', seed: 'e'.repeat(16) + '4', criado_em: 2, tipo: 'objeto' }
    const cabana: PersonagemPrompt = { nome: 'Cabana do Léo', descricao_visual: '', descricao_visual_en: 'wooden cabin in a forest', seed: 'f'.repeat(16) + '5', criado_em: 3, tipo: 'cenario' }
    const r = montar_prompt_cena({
      cena: cena('qualquer', { prompt_visual: 'boy holding an egg', presentes: ['Léo', 'Ovo'], cenario: 'cabana do leo' }),
      personagens: [cabana, ovo, leo],
      resolucao: '720p',
    })
    const i1 = r.positivo.indexOf('small boy, blue cap')
    const i2 = r.positivo.indexOf('big speckled egg')
    const i3 = r.positivo.indexOf('wooden cabin in a forest')
    expect(i1).toBeGreaterThan(0)
    expect(i2).toBeGreaterThan(i1)
    expect(i3).toBeGreaterThan(i2)
    expect(r.negativo).toContain('floating objects')
    expect(r.seed).toBe(seed_de_hex(leo.seed))
  })

  it('Fallback sem presentes: objeto e cenário não são detectados pelo texto', () => {
    const ovo: PersonagemPrompt = { ...ana, nome: 'Ovo', descricao_visual_en: 'big speckled egg', criado_em: 2, tipo: 'objeto' }
    const mata: PersonagemPrompt = { ...beto, nome: 'Mata', descricao_visual_en: 'dense jungle', criado_em: 3, tipo: 'cenario' }
    const r = montar_prompt_cena({ cena: cena('Ana pega o Ovo na Mata'), personagens: [ana, ovo, mata], resolucao: '720p' })
    expect(r.presentes).toEqual(['Ana'])
    expect(r.positivo).not.toContain('big speckled egg')
    expect(r.positivo).not.toContain('dense jungle')
  })
})

// referencias-visuais · 4.1 · Legenda das referências no positivo.
describe('prompt_cena com referências', () => {
  const com_ref = (p: PersonagemPrompt, id: string): PersonagemPrompt => ({ ...p, id, referencia_assinatura: `ass_${id}`, referencia_aprovada_em: 50 })
  const cabana: PersonagemPrompt = { nome: 'Cabana', descricao_visual: 'cabana', descricao_visual_en: 'wooden cabin by a lake', seed: 'd'.repeat(17), criado_em: 3, tipo: 'cenario', id: 'f_cab', referencia_assinatura: 'ass_cab', referencia_aprovada_em: 60 }

  it('a legenda abre o positivo, na ordem das imagens, e o prompt de antes vem depois', () => {
    const e = { cena: cena('Ana na cabana', { prompt_visual: 'a sunny day', cenario: 'Cabana' }), personagens: [com_ref(ana, 'f_ana'), cabana], resolucao: '720p' as const }
    const r = montar_prompt_cena(e)
    expect(r.positivo.startsWith('Reference images: image 1 is the character Ana; image 2 is the location Cabana.')).toBe(true)
    expect(r.referencias.map((x) => x.nome)).toEqual(['Ana', 'Cabana'])
    const sem = montar_prompt_cena({ ...e, personagens: [ana, { ...cabana, id: undefined, referencia_assinatura: null, referencia_aprovada_em: null }] })
    expect(r.positivo.endsWith(sem.positivo)).toBe(true)
  })

  it('o limite do positivo continua valendo e a legenda não é cortada', () => {
    const longa = { ...ana, id: 'f_ana', referencia_assinatura: 'a', referencia_aprovada_em: 1, descricao_visual_en: 'x'.repeat(3000) }
    const r = montar_prompt_cena({ cena: cena('Ana corre', { prompt_visual: 'y'.repeat(2000) }), personagens: [longa], resolucao: '720p' })
    expect(r.positivo.length).toBeLessThanOrEqual(1200)
    expect(r.positivo.startsWith('Reference images: image 1 is the character Ana.')).toBe(true)
  })

  it('sem referência o positivo é o de antes, sem legenda', () => {
    const r = montar_prompt_cena({ cena: cena('Ana caminha'), personagens: [ana], resolucao: '720p' })
    expect(r.positivo).not.toContain('Reference images')
    expect(r.referencias).toEqual([])
    expect(r.sem_referencia).toEqual(['Ana'])
  })
})
