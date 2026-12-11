// formatos · 4.1 · Medidas das referências sem IA: ppm, duração e promessa (origem `medido`).
import { describe, expect, it } from 'vitest'
import { medir_referencias } from '../../../backend/formatos/medidas_referencias'
import type { FichaCanal, FichaVideo } from '../../../compartilhado/contratos/referencias'

function video(m: Partial<FichaVideo['medidos']>, virada: number | null = null): FichaVideo {
  return {
    medidos: { duracao_s: 300, planos: 10, duracao_media_plano_s: 3, cortes_por_minuto: 10, palavras_por_minuto: 150, idioma: 'pt', lufs: null, silencio_percentual: null, trilha_percentual: null, ...m },
    descritos: {
      estilo_visual: '', personagem_fixo: null, texto_na_tela: '', paleta: '', estrutura: '', gancho: null,
      primeira_virada: virada === null ? null : { tempo_s: virada, texto: 'x' }, tom: '', transicoes: '',
    },
    fala_medida: true, licoes: [], como_reproduzir: '', quadros: [],
  }
}

function canal(m: Partial<FichaCanal['medias']>): FichaCanal {
  return { padrao: [], variacoes: [], licoes: [], medias: { duracao_s: 360, cortes_por_minuto: 10, palavras_por_minuto: 140, lufs: null, ...m } }
}

describe('medir_referencias', () => {
  it('médias de ppm, duração (arredondada, em minutos) e promessa das fichas de vídeo', () => {
    const r = medir_referencias({ videos: [video({ palavras_por_minuto: 140, duracao_s: 300 }, 10), video({ palavras_por_minuto: 161, duracao_s: 420 }, 21)], canais: [] })
    expect(r).toEqual({ 'forma.ppm': 151, 'forma.duracao_min': 6, 'forma.promessa_s': 16 })
  })

  it('canal entra com as médias; nulos são ignorados', () => {
    const r = medir_referencias({ videos: [video({ palavras_por_minuto: null })], canais: [canal({ palavras_por_minuto: 120, duracao_s: 540 })] })
    expect(r['forma.ppm']).toBe(120)
    expect(r['forma.duracao_min']).toBe(7)
    expect(r['forma.promessa_s']).toBeUndefined()
  })

  it('limita aos limites do contrato', () => {
    const r = medir_referencias({ videos: [video({ palavras_por_minuto: 300, duracao_s: 30 }, 200), video({ palavras_por_minuto: 280, duracao_s: 60 }, 100)], canais: [] })
    expect(r).toEqual({ 'forma.ppm': 200, 'forma.duracao_min': 3, 'forma.promessa_s': 60 })
    expect(medir_referencias({ videos: [video({ palavras_por_minuto: 50, duracao_s: 7200 }, 1)], canais: [] })).toEqual({ 'forma.ppm': 100, 'forma.duracao_min': 10, 'forma.promessa_s': 5 })
  })

  it('sem fichas ou sem valores: nada medido', () => {
    expect(medir_referencias({ videos: [], canais: [] })).toEqual({})
  })
})
