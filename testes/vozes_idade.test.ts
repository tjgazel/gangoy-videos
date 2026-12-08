// vozes-por-idade · tarefa 1.2 · Catálogo de vozes por faixa etária.
import { describe, expect, it } from 'vitest'
import { listar_vozes, type FuncaoListarVozes } from '../backend/modulos/servico_tts'
import { faixa_da_voz } from '../backend/modulos/vozes_derivadas'

const motor = (ids: string[]): FuncaoListarVozes => () => Promise.resolve(ids.map((id) => ({ id, nome: id })))

describe('Vozes por idade', () => {
  it('motor com pf_dora e pm_alex lista as seis vozes com faixa e gênero', async () => {
    const vozes = await listar_vozes(motor(['pf_dora', 'pm_alex']))
    const esperado: Array<[string, string, string, string]> = [
      ['pf_dora@tom+5', 'Menina 6 anos', 'crianca', 'feminino'],
      ['pf_dora@tom+3', 'Menina 12 anos', 'crianca', 'feminino'],
      ['pm_alex@tom+5', 'Menino 6 anos', 'crianca', 'masculino'],
      ['pm_alex@tom+3', 'Menino 12 anos', 'crianca', 'masculino'],
      ['pf_dora@tom-2@vel0.92', 'Vovó', 'idoso', 'feminino'],
      ['pm_alex@tom-2@vel0.92', 'Vovô', 'idoso', 'masculino'],
    ]
    for (const [id, nome, faixa, genero] of esperado) {
      const v = vozes.find((x) => x.id === id)
      expect(v, id).toBeDefined()
      expect(v).toMatchObject({ nome, faixa_etaria: faixa, genero })
    }
    expect(vozes.find((v) => v.id === 'pf_dora')?.faixa_etaria).toBe('adulto')
  })

  it('sem pm_alex no motor, as três de base masculina não aparecem', async () => {
    const vozes = await listar_vozes(motor(['pf_dora']))
    expect(vozes.filter((v) => v.id.startsWith('pm_alex@'))).toEqual([])
    expect(vozes.filter((v) => v.id.startsWith('pf_dora@')).length).toBe(3)
  })

  it('faixa_da_voz: catálogo, motor e desconhecido', () => {
    expect(faixa_da_voz('pm_alex@tom+3')).toBe('crianca')
    expect(faixa_da_voz('pf_dora@tom-2@vel0.92')).toBe('idoso')
    expect(faixa_da_voz('pm_alex')).toBe('adulto')
    expect(faixa_da_voz('xx_qualquer')).toBe('adulto')
  })
})
