// narracao-primeiro · 1.3 · Prova React 19 + happy-dom: o <Player> do Remotion monta a composição Episodio.
import { render, waitFor } from '@testing-library/react'
import { Player } from '@remotion/player'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Episodio, LINHA_DO_TEMPO_PADRAO, metadados_episodio } from '@compartilhado/video/episodio'
import type { LinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'

describe('Player do Remotion no renderer', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('monta_episodio_com_initialFrame_e_acha_a_imagem', async () => {
    // O <Audio> do Remotion só registra sequência (e exige o provider do Studio) quando NODE_ENV === 'test'.
    vi.stubEnv('NODE_ENV', 'development')
    const linha: LinhaDoTempo = {
      ...LINHA_DO_TEMPO_PADRAO,
      duracao_s: 3,
      trilhas: [
        { id: 'c', tipo: 'cenas', itens: [{ id: 'i1', cena_id: 'c1', inicio_s: 0, fim_s: 3, visual: { tipo: 'imagem', arquivo: 'imagem.png', movimento: 'zoom_in' } }] },
        { id: 'n', tipo: 'narracao', itens: [{ id: 'n1', cena_id: 'c1', inicio_s: 0, fim_s: 3, arquivo: 'audio.wav', volume: 1 }] },
      ],
    }
    const urls = { 'imagem.png': 'http://127.0.0.1/imagem.png', 'audio.wav': 'http://127.0.0.1/audio.wav' }
    const m = metadados_episodio(linha)
    const { container } = render(
      <Player
        component={Episodio}
        inputProps={{ linha_do_tempo: linha, urls }}
        durationInFrames={m.durationInFrames}
        fps={m.fps}
        compositionWidth={m.width}
        compositionHeight={m.height}
        initialFrame={15}
        style={{ width: 270 }}
      />,
    )
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    expect(container.querySelector('img')?.getAttribute('src')).toBe(urls['imagem.png'])
  })
})
