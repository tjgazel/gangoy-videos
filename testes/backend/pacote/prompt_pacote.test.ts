// pacote-publicacao · 2.2 (D3) · Função pura `montar_prompt_pacote` (spec pacote-episodio: "Conteúdo gerado do pacote"
// e "Exemplos das referências estudadas").
import { describe, expect, it } from 'vitest'
import { montar_prompt_pacote, TETO_ENREDO_PACOTE, type EntradaPromptPacote } from '../../../backend/pacote/prompt_pacote'
import { REGRAS_CRIANCAS } from '../../../backend/roteiro/bloco_formato'
import { dados_formato_padrao_teste, origem_campos_padrao_teste } from '../../apoio/formato_padrao'

function entrada(extra: Partial<EntradaPromptPacote> = {}): EntradaPromptPacote {
  const dados = dados_formato_padrao_teste()
  dados.forma.gancho = 'fato chocante em uma frase'
  dados.forma.promessa_s = 20
  dados.tom = 'tenso e direto'
  return {
    serie: { titulo: 'A Ilha Perdida', enredo: 'Um enredo curto.' },
    episodio: { numero: 3, titulo: 'O mapa', resumo: 'Resumo do terceiro episódio.', momentos: ['Primeiro momento.', 'Segundo momento.'] },
    anteriores: ['A chegada', 'A tempestade'],
    formato: { dados, origem_campos: origem_campos_padrao_teste() },
    canal: { idioma: 'pt', publico: 'adultos curiosos', feito_para_criancas: false },
    exemplos: { titulos: [], ganchos: [] },
    ...extra,
  }
}

describe('montar_prompt_pacote', () => {
  it('traz resumo, momentos, títulos anteriores, gancho, tom e promessa do formato', () => {
    const p = montar_prompt_pacote(entrada())
    expect(p).toContain('A Ilha Perdida')
    expect(p).toContain('Resumo do terceiro episódio.')
    expect(p).toContain('Primeiro momento.')
    expect(p).toContain('Segundo momento.')
    expect(p).toContain('A chegada')
    expect(p).toContain('A tempestade')
    expect(p).toContain('fato chocante em uma frase')
    expect(p).toContain('tenso e direto')
    expect(p).toMatch(/20 s/)
    expect(p).toContain('Um enredo curto.')
  })

  it('pede exatamente 5 títulos, promessa e os campos da capa, em JSON', () => {
    const p = montar_prompt_pacote(entrada())
    expect(p).toMatch(/exatamente 5 títulos/)
    for (const campo of ['titulos', 'promessa', 'conceito', 'texto', 'prompt']) expect(p).toContain(`"${campo}"`)
    expect(p).toMatch(/JSON/)
  })

  it('canal em português pede títulos em português; canal en pede títulos e texto da capa em inglês', () => {
    expect(montar_prompt_pacote(entrada())).toMatch(/português/i)
    const en = montar_prompt_pacote(entrada({ canal: { idioma: 'en', publico: 'adults', feito_para_criancas: false } }))
    expect(en).toMatch(/títulos e o texto da capa em inglês/i)
    expect(en).toContain('adults')
  })

  it('canal feito para crianças leva as regras de crianças; os outros não', () => {
    const c = montar_prompt_pacote(entrada({ canal: { idioma: 'pt', publico: 'crianças', feito_para_criancas: true } }))
    expect(c).toContain(REGRAS_CRIANCAS)
    expect(montar_prompt_pacote(entrada())).not.toContain(REGRAS_CRIANCAS)
  })

  it('sem canal valem português e nenhuma linha de público', () => {
    const p = montar_prompt_pacote(entrada({ canal: null }))
    expect(p).toMatch(/português/i)
    expect(p).not.toMatch(/Público:/)
  })

  it('bloco de exemplos com "não copie" quando há exemplos; sem exemplos o bloco some', () => {
    const com = montar_prompt_pacote(entrada({ exemplos: { titulos: ['Título famoso A', 'Título famoso B'], ganchos: ['Gancho famoso'] } }))
    expect(com).toContain('Título famoso A')
    expect(com).toContain('Gancho famoso')
    expect(com).toMatch(/não copie/i)
    const sem = montar_prompt_pacote(entrada())
    expect(sem).not.toMatch(/não copie/i)
    expect(sem).not.toMatch(/exemplos de estilo/i)
  })

  it('instrução do usuário entra como ajuste pedido; sem instrução, não aparece', () => {
    expect(montar_prompt_pacote(entrada({ instrucao: 'Títulos mais curtos' }))).toMatch(/ajuste pedido[^\n]*\n?[^\n]*Títulos mais curtos/i)
    expect(montar_prompt_pacote(entrada())).not.toMatch(/ajuste pedido/i)
  })

  it('enredo cortado em 1.500 caracteres; sem enredo, sem a linha', () => {
    const longo = 'x'.repeat(2000)
    const p = montar_prompt_pacote(entrada({ serie: { titulo: 'S', enredo: longo } }))
    expect(TETO_ENREDO_PACOTE).toBe(1500)
    expect(p).toContain('x'.repeat(1500))
    expect(p).not.toContain('x'.repeat(1501))
    expect(montar_prompt_pacote(entrada({ serie: { titulo: 'S', enredo: null } }))).not.toMatch(/Enredo da série/)
  })

  it('primeiro episódio: sem lista de títulos anteriores', () => {
    const p = montar_prompt_pacote(entrada({ anteriores: [] }))
    expect(p).not.toMatch(/Títulos dos episódios anteriores/)
  })
})
