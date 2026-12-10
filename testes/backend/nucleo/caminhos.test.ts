// imagem-real-por-cena · 2.1 · Helpers de caminho do projeto (base de caminhos da rota de mídia).
// `pasta_projeto` e `pasta_cena` são a única fonte de `projetos/<alias>/cena_<n>`.
import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { pasta_cena, pasta_projeto, pasta_radar_tema } from '../../../backend/nucleo/caminhos'

describe('caminhos do projeto', () => {
  it('pasta_projeto junta workspace, projetos e alias', () => {
    expect(pasta_projeto('/ws', 'a')).toBe(path.join('/ws', 'projetos', 'a'))
  })

  it('pasta_cena termina em cena_<ordem> dentro da pasta do projeto', () => {
    const cena = pasta_cena('/ws', 'a', 2)
    expect(cena).toBe(path.join('/ws', 'projetos', 'a', 'cena_2'))
    expect(path.basename(cena)).toBe('cena_2')
  })

  // descobrir-canais · 1.3 · Pasta dos arquivos de um tema do radar.
  it('pasta_radar_tema junta workspace, radar e id do tema', () => {
    expect(pasta_radar_tema('/ws', 't1')).toBe(path.join('/ws', 'radar', 't1'))
  })
})
