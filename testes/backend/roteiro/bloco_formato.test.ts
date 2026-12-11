// formatos · 3.1 (D6/D7) · Bloco "Formato da série" dos prompts: função pura, sem banco nem Ollama.
import { describe, expect, it } from 'vitest'
import { bloco_formato, trecho_formato, type ContextoFormato } from '../../../backend/roteiro/bloco_formato'
import { formato_da_serie_teste } from '../../apoio/formato_padrao'

function formato() {
  const f = formato_da_serie_teste(5)
  f.dados.forma.gancho = 'GANCHO-fato chocante em uma frase'
  f.dados.forma.promessa_s = 25
  f.dados.forma.fechamento = 'FECHO-convite para o próximo vídeo'
  f.dados.tom = 'TOM-sério e direto'
  f.dados.corpo = { tipo: 'lista', orientacao: 'ORIENTA-itens numerados do menor ao maior' }
  return f
}

const canal_pt = { idioma: 'pt' as const, publico: 'adultos curiosos', feito_para_criancas: false }
const base: ContextoFormato = { fase: 'bloco', primeiro: false, ultimo: false, com_documento: false, modo_documento: null, canal: canal_pt }

describe('bloco_formato — forma por bloco', () => {
  it('primeiro bloco: gancho e promessa, sem fechamento, com o tom', () => {
    const t = bloco_formato(formato(), { ...base, primeiro: true })
    expect(t).toContain('GANCHO-fato chocante')
    expect(t).toMatch(/25 s/)
    expect(t).not.toContain('FECHO-')
    expect(t).toContain('TOM-sério')
  })

  it('último bloco: fechamento, sem gancho, com o tom', () => {
    const t = bloco_formato(formato(), { ...base, ultimo: true })
    expect(t).toContain('FECHO-convite')
    expect(t).not.toContain('GANCHO-')
    expect(t).toContain('TOM-sério')
  })

  it('bloco do meio não leva gancho nem fechamento', () => {
    const t = bloco_formato(formato(), base)
    expect(t).not.toContain('GANCHO-')
    expect(t).not.toContain('FECHO-')
    expect(t).toContain('TOM-sério')
  })

  it('o plano leva a forma inteira', () => {
    const t = bloco_formato(formato(), { ...base, fase: 'plano' })
    expect(t).toContain('GANCHO-')
    expect(t).toContain('FECHO-')
    expect(t).toMatch(/25 s/)
  })

  it('diz o tipo de fala', () => {
    const f = formato()
    expect(bloco_formato(f, base)).toMatch(/diálogo/)
    f.dados.falas = 'so_narrador'
    expect(bloco_formato(f, base)).toMatch(/só o narrador/)
  })
})

describe('bloco_formato — corpo só sem documento ou em inspiração', () => {
  it('sem documento e em inspiração leva o corpo; integral e resumo não', () => {
    const f = formato()
    expect(bloco_formato(f, { ...base, fase: 'plano' })).toContain('ORIENTA-')
    expect(bloco_formato(f, { ...base, fase: 'plano', com_documento: true, modo_documento: 'inspiracao' })).toContain('ORIENTA-')
    for (const modo of ['integral', 'resumo'] as const) {
      const t = bloco_formato(f, { ...base, fase: 'plano', com_documento: true, modo_documento: modo })
      expect(t).not.toContain('ORIENTA-')
      expect(t).not.toMatch(/Corpo/)
      expect(t).toContain('GANCHO-')
    }
  })

  it('o corpo de lista aparece com o tipo', () => {
    expect(bloco_formato(formato(), base)).toMatch(/Corpo \(lista\)/)
  })
})

describe('bloco_formato — teto de 800 caracteres', () => {
  it('formato no tamanho máximo cabe em 800 caracteres', () => {
    const f = formato()
    f.dados.forma.gancho = 'g'.repeat(200)
    f.dados.forma.fechamento = 'f'.repeat(200)
    f.dados.tom = 't'.repeat(200)
    f.dados.corpo.orientacao = 'o'.repeat(300)
    f.dados.licoes = Array.from({ length: 5 }, () => 'l'.repeat(160))
    for (const fase of ['plano', 'bloco'] as const) {
      const t = trecho_formato(f, { ...base, fase, primeiro: true, ultimo: true })
      expect(t.length).toBeLessThanOrEqual(800)
      expect(t.length).toBeGreaterThan(500)
    }
  })

  it('lições cortadas em 5', () => {
    const f = formato()
    f.dados.licoes = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']
    const t = trecho_formato(f, base)
    expect(t).toContain('L5')
    expect(t).not.toContain('L6')
  })
})

describe('bloco_formato — idioma e público do canal', () => {
  it('canal em inglês pede falas, descrições e títulos em inglês e *_pt em português', () => {
    const t = bloco_formato(formato(), { ...base, canal: { ...canal_pt, idioma: 'en' } })
    expect(t).toMatch(/"texto_fala", "descricao" e os títulos em inglês/)
    expect(t).toMatch(/"\*_pt" em português/)
    expect(t).toMatch(/"prompt_visual" em inglês/)
  })

  it('canal em português pede português do Brasil', () => {
    expect(bloco_formato(formato(), base)).toMatch(/"texto_fala", "descricao" e os títulos em português do Brasil/)
  })

  it('sem canal vale português e não há linha de público', () => {
    const t = bloco_formato(formato(), { ...base, canal: null })
    expect(t).toMatch(/títulos em português do Brasil/)
    expect(t).not.toContain('Público')
  })

  it('feito para crianças acrescenta as três regras; sem a marca, só o público', () => {
    const crianca = { idioma: 'pt' as const, publico: 'crianças de 6 a 9 anos', feito_para_criancas: true }
    const com = bloco_formato(formato(), { ...base, canal: crianca })
    expect(com).toContain('Público: crianças de 6 a 9 anos')
    expect(com).toMatch(/sem violência gráfica/)
    expect(com).toMatch(/sem medo intenso/)
    expect(com).toMatch(/linguagem simples/)
    const sem = bloco_formato(formato(), { ...base, canal: { ...crianca, feito_para_criancas: false } })
    expect(sem).toContain('Público: crianças de 6 a 9 anos')
    expect(sem).not.toMatch(/sem violência gráfica|sem medo intenso|linguagem simples/)
  })
})
