// pacote-publicacao · 3.3 (D6) · Bloco "Pacote do episódio" dos prompts de cenas: função pura.
import { describe, expect, it } from 'vitest'
import { bloco_pacote, TETO_BLOCO_PACOTE } from '../../../backend/roteiro/bloco_pacote'

const pacote = {
  titulo: 'O dia em que o rio sumiu',
  promessa: 'Você vai entender por que um rio inteiro desapareceu em uma noite',
}

describe('bloco_pacote — posição do bloco', () => {
  it('primeiro bloco: título, promessa e pedido de apresentar até promessa_s, sem a entrega', () => {
    const t = bloco_pacote(pacote, { primeiro: true, ultimo: false }, 25)
    expect(t).toContain(pacote.titulo)
    expect(t).toContain(pacote.promessa)
    expect(t).toMatch(/apresente a promessa até 25 s, sem entregar a resposta/)
    expect(t).not.toMatch(/entregue o que foi prometido/)
    expect(t).not.toMatch(/não se desvie/)
  })

  it('bloco do meio: título, promessa e sem desvio', () => {
    const t = bloco_pacote(pacote, { primeiro: false, ultimo: false }, 25)
    expect(t).toContain(pacote.titulo)
    expect(t).toContain(pacote.promessa)
    expect(t).toMatch(/não se desvie da promessa/)
    expect(t).not.toMatch(/apresente a promessa/)
    expect(t).not.toMatch(/entregue o que foi prometido/)
  })

  it('último bloco: título, promessa e entrega', () => {
    const t = bloco_pacote(pacote, { primeiro: false, ultimo: true }, 25)
    expect(t).toContain(pacote.titulo)
    expect(t).toContain(pacote.promessa)
    expect(t).toMatch(/entregue o que foi prometido/)
    expect(t).not.toMatch(/apresente a promessa/)
  })

  it('bloco único: apresentar e entregar', () => {
    const t = bloco_pacote(pacote, { primeiro: true, ultimo: true }, 30)
    expect(t).toMatch(/apresente a promessa até 30 s/)
    expect(t).toMatch(/entregue o que foi prometido/)
  })
})

describe('bloco_pacote — teto de 400 caracteres', () => {
  it('título e promessa enormes cabem no teto e o pedido do bloco sobrevive', () => {
    const grande = { titulo: 't'.repeat(300), promessa: 'p'.repeat(600) }
    for (const posicao of [
      { primeiro: true, ultimo: false },
      { primeiro: false, ultimo: false },
      { primeiro: false, ultimo: true },
      { primeiro: true, ultimo: true },
    ]) {
      const t = bloco_pacote(grande, posicao, 25)
      expect(TETO_BLOCO_PACOTE).toBe(400)
      expect(t.length).toBeLessThanOrEqual(400)
      expect(t).toMatch(/apresente a promessa|não se desvie|entregue o que foi prometido/)
    }
  })

  it('pacote normal não é cortado', () => {
    const t = bloco_pacote(pacote, { primeiro: true, ultimo: true }, 25)
    expect(t).not.toContain('…')
    expect(t.length).toBeLessThanOrEqual(400)
  })
})
