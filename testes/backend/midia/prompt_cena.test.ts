// imagem-real-por-cena · 4.1 · Montador puro do prompt de cena (D4–D7).
import { describe, expect, it } from 'vitest'
import { montar_prompt_cena, seed_de_hex, type PersonagemPrompt } from '../../../backend/midia/prompt_cena'
import { computar_seed_cena } from '../../../backend/roteiro/enredo'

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

  it('720p e 1080p geram 1344x768', () => {
    for (const resolucao of ['720p', '1080p'] as const) {
      const r = montar_prompt_cena({ cena: cena('x'), personagens: [], resolucao })
      expect([r.largura, r.altura]).toEqual([1344, 768])
    }
  })

  it('negativo não vazio e positivo até 1200 caracteres', () => {
    const longo: PersonagemPrompt = { ...ana, descricao_visual_en: 'detail '.repeat(300) }
    const r = montar_prompt_cena({ cena: cena('Ana e Beto'), personagens: [longo, beto], resolucao: '720p' })
    expect(r.negativo.length).toBeGreaterThan(0)
    expect(r.positivo.length).toBeLessThanOrEqual(1200)
  })

  it('devolve o estilo como lora', () => {
    const r = montar_prompt_cena({ cena: cena('x'), personagens: [], estilo: 'anime.safetensors', resolucao: '720p' })
    expect(r.lora).toBe('anime.safetensors')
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

  // gatilho-lora · a palavra de ativação da LoRA do catálogo abre o positivo.
  it('Estilo com gatilho: o positivo começa pelo gatilho da LoRA do catálogo', () => {
    const r = montar_prompt_cena({
      cena: cena('paisagem', { prompt_visual: 'girl on the beach' }),
      personagens: [],
      estilo: '3d_render_style_xl.safetensors',
      resolucao: '720p',
    })
    expect(r.positivo.startsWith('3d style')).toBe(true)
    expect(r.positivo).toContain('girl on the beach')
  })

  it('LoRA do usuário: fora do catálogo, o positivo é igual ao sem estilo', () => {
    const base = {
      cena: cena('Ana corre', { prompt_visual: 'woman running' }),
      personagens: [ana],
      resolucao: '720p' as const,
    }
    const com = montar_prompt_cena({ ...base, estilo: 'meu_estilo.safetensors' })
    const sem = montar_prompt_cena({ ...base, estilo: null })
    expect(com.positivo).toBe(sem.positivo)
    expect(com.lora).toBe('meu_estilo.safetensors')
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
