// vozes-ampliadas · 5.2 · Lista das 52 vozes padrão (antes 14) (spec voz-local-voxcpm "Vozes padrão").
import { describe, expect, it } from 'vitest'
import { VOZES_PADRAO, e_narrador_padrao, e_voz_padrao, id_voz_padrao, voz_narrador_padrao, type VozPadrao } from '../../../compartilhado/contratos/vozes_padrao'

const ORIGINAIS = ['crianca_m1', 'crianca_m2', 'crianca_f1', 'crianca_f2', 'adulto_m1', 'adulto_m2', 'adulto_f1', 'adulto_f2', 'idoso_m1', 'idoso_m2', 'idoso_f1', 'idoso_f2', 'narrador_m', 'narrador_f']
const CLONADAS = ['adulto_f3', 'adulto_m3', 'adulto_m4', 'en_adulto_f1', 'en_adulto_f2', 'en_adulto_f3', 'en_adulto_m1', 'en_adulto_m2', 'en_narrador_f', 'en_narrador_m']

describe('lista de vozes padrão', () => {
  it('tem 52 vozes: 26 pt e 26 en', () => {
    expect(VOZES_PADRAO).toHaveLength(52)
    expect(VOZES_PADRAO.filter((v) => v.idioma === 'pt')).toHaveLength(26)
    expect(VOZES_PADRAO.filter((v) => v.idioma === 'en')).toHaveLength(26)
  })

  it('em cada idioma: 4 por gênero e faixa entre personagens, e 2 narradores (um por gênero, adultos)', () => {
    for (const idioma of ['pt', 'en'] as const) {
      for (const faixa of ['crianca', 'adulto', 'idoso'] as const) {
        for (const genero of ['feminino', 'masculino'] as const) {
          const grupo = VOZES_PADRAO.filter((v) => v.idioma === idioma && v.papel === 'personagem' && v.faixa_etaria === faixa && v.genero === genero)
          expect(grupo, `${idioma} ${faixa} ${genero}`).toHaveLength(4)
        }
      }
      const narradores = VOZES_PADRAO.filter((v) => v.idioma === idioma && v.papel === 'narrador')
      expect(narradores.map((v) => [v.genero, v.faixa_etaria]).sort()).toEqual([['feminino', 'adulto'], ['masculino', 'adulto']])
    }
  })

  it('crianças e idosos são sempre desenhados; as clonadas são exatamente as 10 do pacote', () => {
    for (const v of VOZES_PADRAO.filter((x) => x.faixa_etaria !== 'adulto')) expect(v.tipo).toBe('desenhada')
    expect(VOZES_PADRAO.filter((v) => v.tipo === 'clonada').map((v) => v.chave).sort()).toEqual([...CLONADAS].sort())
  })

  it('chaves en levam o prefixo en_; as pt, não', () => {
    for (const v of VOZES_PADRAO) expect(v.chave.startsWith('en_')).toBe(v.idioma === 'en')
  })

  it('as 14 originais seguem intactas, na mesma ordem relativa, e pt vem antes de en', () => {
    expect(VOZES_PADRAO.filter((v) => ORIGINAIS.includes(v.chave)).map((v) => v.chave)).toEqual(ORIGINAIS)
    const ultimo_pt = VOZES_PADRAO.map((v) => v.idioma).lastIndexOf('pt')
    expect(VOZES_PADRAO.findIndex((v) => v.idioma === 'en')).toBe(ultimo_pt + 1)
    const pt = VOZES_PADRAO.filter((v) => v.idioma === 'pt')
    expect(pt.at(-2)?.chave).toBe('narrador_m')
    expect(pt.at(-1)?.chave).toBe('narrador_f')
    const adulto_m1 = VOZES_PADRAO.find((v) => v.chave === 'adulto_m1')
    expect(adulto_m1).toMatchObject({ idioma: 'pt', tipo: 'desenhada', semente: 11, descricao: 'A Brazilian man in his mid thirties, firm and confident male voice, medium-low pitch' })
    for (const v of VOZES_PADRAO.filter((x) => ORIGINAIS.includes(x.chave))) {
      expect(v.idioma).toBe('pt')
      expect(v.tipo).toBe('desenhada')
      expect(v.papel).toBe(v.chave.startsWith('narrador') ? 'narrador' : 'personagem')
    }
  })

  it('tem chaves, ids e nomes únicos, semente inteira e descrição nas desenhadas', () => {
    const ids = VOZES_PADRAO.map((v) => id_voz_padrao(v.chave))
    expect(new Set(ids).size).toBe(52)
    expect(new Set(VOZES_PADRAO.map((v) => v.nome)).size).toBe(52)
    expect(ids[0]).toBe('padrao-crianca_m1')
    for (const v of VOZES_PADRAO) {
      expect(Number.isInteger(v.semente)).toBe(true)
      if (v.tipo === 'desenhada') expect(v.descricao.length).toBeGreaterThan(20)
    }
  })

  it('descrições distintas; as do conjunto en não dizem Brazilian; as novas pt dizem Brazilian', () => {
    const desenhadas = VOZES_PADRAO.filter((v): v is Extract<VozPadrao, { tipo: 'desenhada' }> => v.tipo === 'desenhada')
    expect(new Set(desenhadas.map((v) => v.descricao)).size).toBe(desenhadas.length)
    for (const v of desenhadas.filter((x) => x.idioma === 'en')) expect(v.descricao).not.toMatch(/brazil/i)
    for (const v of desenhadas.filter((x) => x.idioma === 'pt' && !ORIGINAIS.includes(x.chave))) expect(v.descricao).toMatch(/Brazilian/)
  })

  it('reconhece o id padrão com e sem o prefixo do provedor', () => {
    expect(e_voz_padrao('voxcpm/padrao-idoso_f1')).toBe(true)
    expect(e_voz_padrao('padrao-idoso_f1')).toBe(true)
    expect(e_voz_padrao('voxcpm/3f2a')).toBe(false)
  })

  const lista: readonly VozPadrao[] = [
    { chave: 'narrador_m', nome: 'N', tipo: 'desenhada', idioma: 'pt', papel: 'narrador', genero: 'masculino', faixa_etaria: 'adulto', semente: 1, descricao: 'x' },
    { chave: 'narrador_f', nome: 'Na', tipo: 'desenhada', idioma: 'pt', papel: 'narrador', genero: 'feminino', faixa_etaria: 'adulto', semente: 1, descricao: 'x' },
    { chave: 'en_narrador_m', nome: 'EN', tipo: 'clonada', idioma: 'en', papel: 'narrador', genero: 'masculino', faixa_etaria: 'adulto', semente: 1 },
    { chave: 'en_narrador_f', nome: 'ENa', tipo: 'clonada', idioma: 'en', papel: 'narrador', genero: 'feminino', faixa_etaria: 'adulto', semente: 1 },
    { chave: 'en_adulto_f1', nome: 'EA', tipo: 'clonada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 1 },
  ]

  it('voz_narrador_padrao devolve a narradora feminina do idioma, com o prefixo do provedor', () => {
    expect(voz_narrador_padrao('pt', lista)).toBe('voxcpm/padrao-narrador_f')
    expect(voz_narrador_padrao('en', lista)).toBe('voxcpm/padrao-en_narrador_f')
    expect(voz_narrador_padrao('pt')).toBe('voxcpm/padrao-narrador_f')
  })

  it('e_narrador_padrao consulta o papel na lista, com ou sem voxcpm/', () => {
    expect(e_narrador_padrao('voxcpm/padrao-en_narrador_m', lista)).toBe(true)
    expect(e_narrador_padrao('padrao-narrador_f', lista)).toBe(true)
    expect(e_narrador_padrao('voxcpm/padrao-en_adulto_f1', lista)).toBe(false)
    expect(e_narrador_padrao('voxcpm/3f2a', lista)).toBe(false)
    expect(e_narrador_padrao('padrao-narrador_m')).toBe(true)
    expect(e_narrador_padrao('padrao-adulto_m1')).toBe(false)
  })
})
