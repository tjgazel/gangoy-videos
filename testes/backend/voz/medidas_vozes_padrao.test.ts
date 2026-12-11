// vozes-automaticas · 2.5 · D3 · D11 · Medidas das vozes padrão entregues no pacote (`banco/vozes_padrao/medidas.json`),
// medidas com o VoxCPM2 real: uma entrada por voz da lista, com o MFCC de 38 números e a altura.
import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { VOZES_PADRAO, id_voz_padrao } from '../../../compartilhado/contratos/vozes_padrao'
import { carregar_medidas_padrao } from '../../../backend/voz/medidas_voz'
import { TAMANHO_MFCC } from '../../../backend/voz/medidor_voz'

const ARQUIVO = path.join(__dirname, '../../../banco/vozes_padrao/medidas.json')

describe('medidas das vozes padrão no pacote', () => {
  const medidas = carregar_medidas_padrao(ARQUIVO)

  it('o arquivo existe e é válido', () => {
    expect(medidas).not.toBeNull()
  })

  it('tem exatamente as 52 vozes da lista, cada uma com 38 números e altura medida', () => {
    const ids = VOZES_PADRAO.map((v) => id_voz_padrao(v.chave)).sort()
    expect(Object.keys(medidas?.vozes ?? {}).sort()).toEqual(ids)
    expect(ids).toHaveLength(52)
    for (const id of ids) {
      const m = medidas!.vozes[id]
      expect(m.mfcc).toHaveLength(TAMANHO_MFCC)
      expect(m.mfcc.every((n) => Number.isFinite(n))).toBe(true)
      expect(m.f0_mediana_hz).toBeGreaterThan(0)
    }
  })
})
