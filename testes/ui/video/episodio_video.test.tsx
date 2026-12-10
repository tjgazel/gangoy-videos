// narracao-primeiro · 5.3 · Composição única da linha do tempo, vista no Player do Remotion.
import { render, waitFor } from '@testing-library/react'
import { Player } from '@remotion/player'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'
import { Episodio, metadados_episodio } from '@compartilhado/video/episodio'

const FPS = 30
// 3 cenas: [0; 2,4] imagem, [2,4; 4] espera, [4; 5,8] imagem. Duas falas.
function linha(): LinhaDoTempo {
  return {
    versao: 1,
    fps: FPS,
    largura: 1080,
    altura: 1920,
    duracao_s: 5.8,
    estilo_legenda: { fonte: 'Inter', cor_texto: '#FFFFFF', cor_destaque: '#F5B700', posicao: 'baixo', max_palavras: 4 },
    trilhas: [
      {
        id: 't_cenas',
        tipo: 'cenas',
        itens: [
          { id: 'i1', cena_id: 'c1', inicio_s: 0, fim_s: 2.4, visual: { tipo: 'imagem', arquivo: 'cenas/1.png', movimento: 'zoom_in' } },
          { id: 'i2', cena_id: 'c2', inicio_s: 2.4, fim_s: 4, visual: { tipo: 'espera', numero: 2 } },
          { id: 'i3', cena_id: 'c3', inicio_s: 4, fim_s: 5.8, visual: { tipo: 'imagem', arquivo: 'cenas/3.png', movimento: 'pan_direita' } },
        ],
      },
      {
        id: 't_fala',
        tipo: 'narracao',
        itens: [
          { id: 'n1', cena_id: 'c1', inicio_s: 0, fim_s: 2.4, arquivo: 'falas/1.wav', volume: 1 },
          { id: 'n3', cena_id: 'c3', inicio_s: 4, fim_s: 5.8, arquivo: 'falas/3.wav', volume: 1 },
        ],
      },
      { id: 't_leg', tipo: 'legenda', itens: [] },
    ],
  }
}
const urls = {
  'cenas/1.png': 'http://127.0.0.1/1.png',
  'cenas/3.png': 'http://127.0.0.1/3.png',
  'falas/1.wav': 'http://127.0.0.1/1.wav',
  'falas/3.wav': 'http://127.0.0.1/3.wav',
}

function montar(quadro: number, lt: LinhaDoTempo = linha(), mapa: Record<string, string> = urls) {
  return render(
    <Player
      component={Episodio}
      inputProps={{ linha_do_tempo: lt, urls: mapa }}
      durationInFrames={metadados_episodio(lt).durationInFrames}
      fps={FPS}
      compositionWidth={lt.largura}
      compositionHeight={lt.altura}
      initialFrame={quadro}
      style={{ width: 270 }}
    />,
  )
}

describe('Episodio (composição única)', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('metadados_da_linha_do_tempo: 174 quadros, fps e tamanho', () => {
    expect(metadados_episodio(linha())).toEqual({ durationInFrames: 174, fps: 30, width: 1080, height: 1920 })
  })

  it('quadro_71_mostra_a_cena_1_e_72_a_cena_2_com_visual_de_imagem', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    const { container } = montar(71)
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    expect(container.querySelector('img')?.getAttribute('src')).toBe(urls['cenas/1.png'])
  })

  it('visual_espera_mostra_cena_2_ainda_nao_gerada', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    const { container } = montar(Math.round(3 * FPS))
    await waitFor(() => expect(container.textContent).toContain('Cena 2 ainda não gerada'))
    expect(container.querySelector('img')).toBeNull()
  })

  it('depois_da_espera_aparece_a_cena_3', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    const { container } = montar(Math.round(4.5 * FPS))
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe(urls['cenas/3.png']))
    expect(container.textContent).not.toContain('ainda não gerada')
  })

  it('um_audio_por_item_de_narracao_no_seu_intervalo', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    // O Player mantém tags de áudio reservas sem `src`; só o <Audio> da fala ativa recebe a URL da sua fala.
    const falas = (c: HTMLElement) =>
      Array.from(c.querySelectorAll('audio'))
        .map((a) => a.getAttribute('src'))
        .filter((s) => s?.startsWith('http'))
    const na_fala_1 = montar(30)
    await waitFor(() => expect(falas(na_fala_1.container)).toEqual([urls['falas/1.wav']]))
    na_fala_1.unmount()
    const na_espera = montar(Math.round(3 * FPS))
    await waitFor(() => expect(na_espera.container.textContent).toContain('Cena 2'))
    expect(falas(na_espera.container)).toEqual([])
    na_espera.unmount()
    const na_fala_3 = montar(Math.round(4.5 * FPS))
    await waitFor(() => expect(falas(na_fala_3.container)).toEqual([urls['falas/3.wav']]))
  })

  it('marcador_congelar_final_chega_ao_visual_e_o_congelamento_vem_do_offthreadvideo', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    const com_video = (congelar_final: boolean) => {
      const lt = linha()
      ;(lt.trilhas[0].itens[0] as { visual: unknown }).visual = { tipo: 'video', arquivo: 'cenas/1.mp4', congelar_final }
      return lt
    }
    const urls_video = { ...urls, 'cenas/1.mp4': 'http://127.0.0.1/1.mp4' }
    const curto = render(
      <Player component={Episodio} inputProps={{ linha_do_tempo: com_video(true), urls: urls_video }} durationInFrames={174}
        fps={FPS} compositionWidth={1080} compositionHeight={1920} initialFrame={60} style={{ width: 270 }} />,
    )
    await waitFor(() => expect(curto.container.querySelector('[data-visual="video"]')).not.toBeNull())
    expect(curto.container.querySelector('[data-visual="video"]')?.getAttribute('data-congelar-final')).toBe('true')
    curto.unmount()
    const normal = montar(60, com_video(false), urls_video)
    await waitFor(() => expect(normal.container.querySelector('[data-visual="video"]')).not.toBeNull())
    expect(normal.container.querySelector('[data-visual="video"]')?.getAttribute('data-congelar-final')).toBe('false')
  })
})
