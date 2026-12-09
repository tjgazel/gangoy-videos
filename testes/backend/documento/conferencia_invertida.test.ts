// resumo-fiel-documento · 3.3 · Conferência invertida (spec resumo-fiel-documento — "Conferência invertida"; design D8).
import { describe, expect, it } from 'vitest'
import { termos_sem_fonte } from '../../../backend/documento/conferencia_invertida'

const FONTE = 'No princípio, Deus criou os céus e a terra. Adão viveu no Éden e deu nome aos animais. No sétimo dia, 7 dias depois, Deus descansou.'

describe('termos_sem_fonte', () => {
  it('nome ausente do recorte é apontado', () => {
    expect(termos_sem_fonte(['Depois, Adão seguiu para Jerusalém com a família.'], FONTE)).toEqual(['Jerusalém'])
  })

  it('palavra no começo da frase ou depois de travessão não conta como nome', () => {
    const falas = ['Então tudo mudou. Assim, Adão viu o jardim!', '— Quem está aí? — perguntou Adão.', '"Olha", disse Deus.']
    expect(termos_sem_fonte(falas, FONTE)).toEqual([])
  })

  it('compara sem acento e sem maiúsculas', () => {
    expect(termos_sem_fonte(['Ali estava o jardim do Eden, criado por DEUS.'], FONTE)).toEqual([])
  })

  it('números com algarismos precisam existir no recorte', () => {
    expect(termos_sem_fonte(['Em 7 dias tudo ficou pronto, e Adão viveu 40 anos.'], FONTE)).toEqual(['40'])
  })

  it('nomes extras (elenco, título) contam como fonte e termos repetidos aparecem uma vez', () => {
    const falas = ['O narrador Lucas lembrou de Noé. Depois, Noé e Lucas voltaram.']
    expect(termos_sem_fonte(falas, FONTE, ['Lucas'])).toEqual(['Noé'])
  })
})
