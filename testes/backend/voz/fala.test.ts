// Rubricas de fala (travessão + verbo de elocução): `limpar_rubrica` deixa só o que é falado.
import { describe, expect, it } from 'vitest'
import { limpar_rubrica } from '../../../backend/voz/fala'

describe('fala · limpar_rubrica', () => {
  it('tira o travessão inicial e a rubrica após travessão', () => {
    expect(limpar_rubrica('— É a mesma música — disse ela, baixinho.')).toBe('É a mesma música.')
  })
  it('narração sem travessão nem vírgula+verbo fica igual', () => {
    expect(limpar_rubrica('Ele disse que ia chover.')).toBe('Ele disse que ia chover.')
  })
  it('vírgula + verbo de elocução corta e põe ponto', () => {
    expect(limpar_rubrica('Você vem amanhã, perguntou Davi.')).toBe('Você vem amanhã.')
  })
  it('meia-risca e "!" são mantidos', () => {
    expect(limpar_rubrica('– Olá! – gritou Zé.')).toBe('Olá!')
  })
  it('só travessão inicial', () => {
    expect(limpar_rubrica('— Vamos embora.')).toBe('Vamos embora.')
  })
  it('hífen + espaço no início também sai', () => {
    expect(limpar_rubrica('- Vamos embora.')).toBe('Vamos embora.')
  })
  it('aspas + travessão (decisão): as aspas que envolvem o travessão saem junto', () => {
    expect(limpar_rubrica('"— Espera" — pediu a avó.')).toBe('Espera.')
  })
  it('vazio devolve vazio', () => {
    expect(limpar_rubrica('')).toBe('')
  })
  it("travessão no meio da narração, sem verbo de elocução, não corta", () => {
    expect(limpar_rubrica("Ele correu — rápido — até a casa.")).toBe("Ele correu — rápido — até a casa.")
    expect(limpar_rubrica("— Olha — e apontou a lua.")).toBe("Olha — e apontou a lua.")
  })
  it("rubrica que continua da cena anterior sai, e fala em minúscula sem outro travessão fica", () => {
    expect(limpar_rubrica("— com os olhos brilhando. — Foi o seu avô quem amarrou essa fita,")).toBe("Foi o seu avô quem amarrou essa fita.")
    expect(limpar_rubrica("no dia em que o moinho parou.")).toBe("no dia em que o moinho parou.")
  })
  it("narração sem rubrica mantém a pontuação final", () => {
    expect(limpar_rubrica("Numa manhã de vento forte,")).toBe("Numa manhã de vento forte,")
  })
})
