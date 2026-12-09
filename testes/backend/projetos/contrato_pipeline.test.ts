// estudio-shell-ui · 5.1 · Contrato da pipeline de produção.
import { describe, expect, it } from 'vitest'
import { ORDEM_ETAPAS, esquema_etapa, esquema_pipeline } from '../../../compartilhado/contratos/pipeline'

describe('contrato da pipeline', () => {
  it('esquema_pipeline aceita etapa válida e rejeita estado desconhecido', () => {
    const ok = { etapas: [{ id: 'voz', estado: 'pendente', feitas: 0, total: 3 }] }
    expect(esquema_pipeline.parse(ok)).toEqual(ok)
    const ruim = { etapas: [{ id: 'voz', estado: 'feito', feitas: 0, total: 3 }] }
    expect(() => esquema_pipeline.parse(ruim)).toThrow()
  })

  it('esquema_etapa aceita motivo e rejeita campo extra', () => {
    expect(
      esquema_etapa.parse({ id: 'montagem', estado: 'bloqueada', feitas: 0, total: 1, motivo: 'x' }),
    ).toBeTruthy()
    expect(() =>
      esquema_etapa.parse({ id: 'voz', estado: 'pronta', feitas: 1, total: 1, extra: 1 }),
    ).toThrow()
  })

  it('ORDEM_ETAPAS lista as seis etapas na ordem', () => {
    expect([...ORDEM_ETAPAS]).toEqual(['roteiro', 'personagens', 'cenas', 'voz', 'render', 'montagem'])
  })
})
