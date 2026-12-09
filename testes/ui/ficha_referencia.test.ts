// estudar-referencias · 4.2 · Ficha do canal e fichas dos vídeos estudados (spec estudo-referencias).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { corpo_documento, montar, sem_lixo } from './montar'
import type { FichaCanal, FichaVideo, Referencia, VideoReferencia } from '../../compartilhado/contratos/referencias'
import { API_BASE } from '../../frontend/src/config'
import FichaReferencia from '../../frontend/src/componentes/referencias/ficha_referencia.vue'

function ficha_video(extra: Partial<FichaVideo> = {}): FichaVideo {
  return {
    medidos: {
      duracao_s: 125,
      planos: 40,
      duracao_media_plano_s: 3.1,
      cortes_por_minuto: 19.2,
      palavras_por_minuto: null,
      idioma: 'en',
      lufs: -14.2,
      silencio_percentual: 8,
      trilha_percentual: 75,
    },
    descritos: {
      estilo_visual: 'Animação 2D chapada',
      personagem_fixo: true,
      texto_na_tela: 'Legendas grandes',
      paleta: 'Tons pastel',
      estrutura: 'Gancho, conflito, virada',
      gancho: { tempo_s: 3, texto: 'Pergunta direta ao público' },
      primeira_virada: { tempo_s: 65, texto: 'O vilão aparece' },
      tom: 'Bem-humorado',
      transicoes: 'Cortes secos',
    },
    fala_medida: false,
    licoes: ['Lição 1', 'Lição 2', 'Lição 3', 'Lição 4', 'Lição 5'],
    como_reproduzir: 'Use planos curtos e gancho nos 3 primeiros segundos.',
    quadros: ['quadro_001.jpg', 'quadro_002.jpg', 'quadro_003.jpg'],
    ...extra,
  }
}

function video(ficha: FichaVideo | null): VideoReferencia {
  return {
    id: 'v1',
    referencia_id: 'r1',
    video_id: 'abc123',
    titulo: 'Vídeo de teste',
    duracao_s: 125,
    views: 1000,
    publicado_em: null,
    selecionado: true,
    estado: ficha ? 'estudado' : 'pendente',
    erro: null,
    ficha,
    atualizada_em: 1,
  }
}

const canal: FichaCanal = {
  padrao: ['Abertura com pergunta'],
  variacoes: ['Às vezes sem narração'],
  medias: { duracao_s: 610, cortes_por_minuto: 12.5, palavras_por_minuto: 150, lufs: null },
  licoes: ['Ritmo acelerado'],
}

function ref(ficha_canal: FichaCanal | null, videos: VideoReferencia[]): Referencia {
  return {
    id: 'r1',
    tipo: 'canal',
    url: 'https://youtube.com/@x',
    nome: 'Canal X',
    idioma: 'en',
    estado: 'estudada',
    erro: null,
    ficha_canal,
    criada_em: 1,
    atualizada_em: 1,
    videos,
    canais: [],
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  corpo_documento().innerHTML = ''
})

describe('ficha_referencia', () => {
  it('ficha_do_canal_com_medias_e_listas', () => {
    const w = montar(FichaReferencia, { props: { referencia: ref(canal, []) } })
    const fc = w.find('[data-testid="ficha-canal"]')
    expect(fc.exists()).toBe(true)
    const t = fc.text()
    expect(t).toContain('10:10')
    expect(t).toContain('12,5')
    expect(t).toContain('150')
    expect(t).toContain('não medido') // LUFS null
    expect(t).toContain('Padrão')
    expect(t).toContain('Abertura com pergunta')
    expect(t).toContain('Variações')
    expect(t).toContain('Às vezes sem narração')
    expect(t).toContain('Lições')
    expect(t).toContain('Ritmo acelerado')
    expect(w.find('[data-testid="ficha-video"]').exists()).toBe(false)
    expect(sem_lixo(w)).toEqual([])
  })

  it('ficha_do_video_com_fala_nao_medida_gancho_licoes_e_quadros', async () => {
    const w = montar(FichaReferencia, { props: { referencia: ref(null, [video(ficha_video()), video(null)]) } })
    const fv = w.findAll('[data-testid="ficha-video"]')
    expect(fv).toHaveLength(1)
    const t = fv[0].text()
    expect(t).toContain('Vídeo de teste')
    expect(t).toContain('fala não medida')
    expect(t).toContain('00:03')
    expect(t).toContain('Pergunta direta ao público')
    expect(t).toContain('01:05')
    expect(t).toContain('-14,2')
    expect(t).toContain('Use planos curtos')
    for (let i = 1; i <= 5; i++) expect(t).toContain(`Lição ${i}`)
    const imgs = w.findAll('[data-testid="quadro-ficha"] img')
    expect(imgs).toHaveLength(3)
    expect(imgs[0].attributes('src')).toBe(`${API_BASE}/api/referencias/r1/quadros/abc123/quadro_001.jpg`)
    expect(imgs[0].attributes('loading')).toBe('lazy')
    expect(imgs[0].attributes('alt')).toContain('Vídeo de teste')
    expect(w.find('[data-testid="ficha-canal"]').exists()).toBe(false)

    await w.findAll('[data-testid="quadro-ficha"]')[1].trigger('click')
    await flushPromises()
    const ampliado = corpo_documento().querySelector('[data-testid="quadro-ampliado"]') as unknown as {
      getAttribute(n: string): string | null
    } | null
    expect(ampliado?.getAttribute('src')).toBe(`${API_BASE}/api/referencias/r1/quadros/abc123/quadro_002.jpg`)
    w.unmount()
  })

  it('lufs_nulo_no_video_mostra_nao_medido', () => {
    const f = ficha_video()
    f.medidos.lufs = null
    const w = montar(FichaReferencia, { props: { referencia: ref(null, [video(f)]) } })
    expect(w.find('[data-testid="ficha-video"]').text()).toContain('não medido')
  })

  it('sem_fichas_nao_renderiza_nada', () => {
    const w = montar(FichaReferencia, { props: { referencia: ref(null, [video(null)]) } })
    expect(w.text()).toBe('')
    expect(w.find('[data-testid="ficha-canal"]').exists()).toBe(false)
    expect(w.find('[data-testid="ficha-video"]').exists()).toBe(false)
  })
})
