// descobrir-canais · 3.2 · Painel do nicho, evolução entre buscas e comparação de temas (spec
// radar-nichos). Funções puras sobre candidatos e buscas já lidos; sem banco.
import { describe, expect, it } from 'vitest'
import {
  calcular_painel,
  comparar_temas,
  evolucao_buscas,
  variacao_candidato,
} from '../../../backend/radar/painel_nicho'
import type { Busca, Candidato, PainelNicho, Parecer, Triagem, VideoAmostra } from '../../../compartilhado/contratos/radar'

const AGORA = Date.parse('2026-12-10T12:00:00Z')
const DIA = 86_400_000
const meses_atras = (m: number) => new Date(AGORA - m * 30.44 * DIA).toISOString()

function video(views: number, dias_atras: number): VideoAmostra {
  return { video_id: `v${views}-${dias_atras}`, titulo: 't', views, publicado_em: new Date(AGORA - dias_atras * DIA).toISOString(), duracao_s: 600, thumbnail: null }
}

let seq = 0
function candidato(p: Partial<Candidato> = {}): Candidato {
  seq += 1
  return {
    id: `c${seq}`, tema_id: 't1', canal_yt_id: `UC${seq}`, nome: `Canal ${seq}`, url: 'https://youtube.com/x', idioma: 'pt',
    pais: null, inscritos: 100_000, views_total: null, num_videos: null, criado_no_youtube: meses_atras(36),
    amostra: [video(1_000, 3)], nota: 50, componentes: null, anterior: null, parcial: false, triagem: null,
    estado: 'novo', referencia_id: null, busca_id: 'b1', criado_em: 0, atualizado_em: 0, ...p,
  }
}

const triagem = (veredito: Triagem['veredito']): Triagem => ({ veredito, tem_rosto: false, estilo: 'e', motivo: 'm' })

describe('calcular_painel', () => {
  it('conta por idioma, sem os descartados: novos, pequenos em alta e concentração', () => {
    const lista: Candidato[] = [
      // 3 novos (até 12 meses), 2 deles pequenos em alta (< 50 mil inscritos, mediana/inscritos >= 1)
      candidato({ inscritos: 10_000, criado_no_youtube: meses_atras(6), amostra: [video(20_000, 2)] }),
      candidato({ inscritos: 40_000, criado_no_youtube: meses_atras(11), amostra: [video(40_000, 4)] }),
      candidato({ inscritos: 200_000, criado_no_youtube: meses_atras(3), amostra: [video(1_000, 4)] }),
      // 6 antigos, 30d: 5.000, 4.000, 3.000 (maiores) + 3 de 1.000
      candidato({ amostra: [video(5_000, 2)] }),
      candidato({ amostra: [video(4_000, 2)] }),
      candidato({ amostra: [video(3_000, 2)] }),
      candidato({ amostra: [video(1_000, 2)] }),
      candidato({ amostra: [video(1_000, 2)] }),
      candidato({ amostra: [video(1_000, 2)] }),
      // descartado: fica fora de tudo
      candidato({ estado: 'descartado', inscritos: 1_000, criado_no_youtube: meses_atras(1), amostra: [video(999_999, 1)] }),
      // outro idioma não entra no pt
      candidato({ idioma: 'en' }),
    ]
    const p = calcular_painel(lista, ['pt', 'en'], AGORA)
    expect(p.pt).toMatchObject({ canais: 9, novos: 3, pequenos_em_alta: 2 })
    // 30d: 20k+40k+1k+5k+4k+3k+3k = 76k; top 3 = 40k+20k+5k = 65k
    expect(p.pt!.concentracao).toBeCloseTo(65_000 / 76_000, 5)
    expect(p.en!.canais).toBe(1)
  })

  it('fatia dark só entre os triados; nula sem triados', () => {
    const sem = calcular_painel([candidato(), candidato()], ['pt'], AGORA)
    expect(sem.pt!.fatia_dark).toBeNull()
    const lista = [
      candidato({ triagem: triagem('sim') }),
      candidato({ triagem: triagem('nao') }),
      candidato({ triagem: triagem('incerto') }),
      candidato({ triagem: triagem('sim') }),
      candidato(),
    ]
    expect(calcular_painel(lista, ['pt'], AGORA).pt!.fatia_dark).toBeCloseTo(2 / 4, 5)
  })

  it('mediana de views dos vídeos recentes e valores nulos quando não há dado', () => {
    const lista = [candidato({ amostra: [video(100, 1), video(300, 2), video(900, 90)] }), candidato({ amostra: [video(200, 3)] })]
    expect(calcular_painel(lista, ['pt'], AGORA).pt!.mediana_views).toBe(200)
    const vazio = calcular_painel([], ['pt'], AGORA).pt!
    expect(vazio).toEqual({ canais: 0, novos: 0, pequenos_em_alta: 0, mediana_views: null, concentracao: null, fatia_dark: null })
  })
})

const painel = (pt: number | null, en?: number): PainelNicho => {
  const base = { novos: 0, pequenos_em_alta: 0, mediana_views: null, concentracao: null, fatia_dark: null }
  return { ...(pt === null ? {} : { pt: { canais: pt, ...base } }), ...(en === undefined ? {} : { en: { canais: en, ...base } }) }
}

function busca(id: string, concluida_em: number | null, p: PainelNicho | null, estado: Busca['estado'] = 'concluida'): Busca {
  return {
    id, tema_id: 't1', termos: {}, fonte: 'api', estado, erro: null, custo_estimado: null, custo_real: null,
    painel: p, parecer: null, criada_em: concluida_em ?? 0, concluida_em,
  }
}

describe('evolucao_buscas', () => {
  it('a variação de canais em pt entre 9 e 12 é +3', () => {
    const ev = evolucao_buscas([busca('b2', 2000, painel(12)), busca('b1', 1000, painel(9))])
    expect(ev.map((e) => e.busca.id)).toEqual(['b2', 'b1']) // mais recente primeiro
    expect(ev[0]!.variacao.pt!.canais).toBe(3)
  })

  it('primeira busca: todas as variações nulas, não zeradas', () => {
    const ev = evolucao_buscas([busca('b1', 1000, painel(9))])
    expect(ev[0]!.variacao.pt).toEqual({ canais: null, novos: null, pequenos_em_alta: null, mediana_views: null, concentracao: null, fatia_dark: null })
  })

  it('idioma que não existia na busca anterior fica nulo; buscas não concluídas são ignoradas', () => {
    const ev = evolucao_buscas([busca('b3', 3000, painel(10, 4)), busca('b2', 2000, null, 'erro'), busca('b1', 1000, painel(9))])
    expect(ev.map((e) => e.busca.id)).toEqual(['b3', 'b1'])
    expect(ev[0]!.variacao.pt!.canais).toBe(1)
    expect(ev[0]!.variacao.en!.canais).toBeNull()
  })
})

describe('variacao_candidato', () => {
  it('diferença da nota e dos inscritos desde a busca anterior; nula sem anterior ou sem um dos lados', () => {
    expect(variacao_candidato(candidato({ nota: 70, inscritos: 12_000, anterior: { nota: 60, inscritos: 10_000, busca_id: 'b0' } }))).toEqual({ nota: 10, inscritos: 2_000 })
    expect(variacao_candidato(candidato())).toEqual({ nota: null, inscritos: null })
    expect(variacao_candidato(candidato({ nota: 70, inscritos: null, anterior: { nota: null, inscritos: 5, busca_id: 'b0' } }))).toEqual({ nota: null, inscritos: null })
  })
})

describe('comparar_temas', () => {
  it('traz painel e parecer da última busca concluída e marca "sem busca" o tema sem nenhuma', () => {
    const parecer: Parecer = { oportunidade: 'alta', saturacao: 'baixa', riscos: [], angulos: ['a', 'b', 'c'], resumo: 'r' }
    const com = { ...busca('b2', 2000, painel(12)), parecer }
    const r = comparar_temas([
      { tema_id: 't1', buscas: [busca('b1', 1000, painel(9)), com, busca('b3', null, null, 'pendente')] },
      { tema_id: 't2', buscas: [busca('bx', null, null, 'erro')] },
    ])
    expect(r[0]).toEqual({ tema_id: 't1', sem_busca: false, busca_id: 'b2', painel: painel(12), parecer })
    expect(r[1]).toEqual({ tema_id: 't2', sem_busca: true })
  })
})
