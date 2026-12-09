// O teto de cenas de um bloco acompanha a duração: cenas têm de 3 a 6 s, então um bloco de L segundos
// pode precisar de até ceil(L / 3) cenas. O teto configurado (padrão 30) vale como mínimo.
import { describe, expect, it } from 'vitest'
import { teto_do_bloco, TETO_CENAS_MAXIMO, TETO_CENAS_PADRAO } from '../../../backend/roteiro/enredo'

describe('teto_do_bloco', () => {
  it('bloco curto: vale o teto configurado', () => {
    expect(teto_do_bloco(TETO_CENAS_PADRAO, 60)).toBe(30)
  })

  it('bloco longo: sobe para caber cenas de 3 s no limite do bloco', () => {
    expect(teto_do_bloco(30, 132)).toBe(44)
    // episódio de 10 min em 7 blocos: limite de 94 s
    expect(teto_do_bloco(30, 94)).toBe(32)
  })

  it('teto configurado maior continua valendo', () => {
    expect(teto_do_bloco(100, 60)).toBe(100)
  })

  it('nunca passa do máximo', () => {
    expect(teto_do_bloco(30, 1000)).toBe(TETO_CENAS_MAXIMO)
  })
})
