// kits-e-motores · 4.4 · O vídeo de IA da tela do episódio depende do kit `video_ia` instalado.
import { describe, expect, it } from 'vitest'
import { kit_video_ok } from '@/componentes/episodio/tela/use_derivados_episodio'

describe('kit_video_ok', () => {
  it('Ken Burns não precisa de kit', () => {
    expect(kit_video_ok('ken_burns', [])).toBe(true)
  })
  it('movimento por IA exige o kit video_ia instalado', () => {
    expect(kit_video_ok('wan', [{ id: 'video_ia', estado: 'instalado' }])).toBe(true)
    expect(kit_video_ok('wan', [{ id: 'video_ia', estado: 'parcial' }])).toBe(false)
    expect(kit_video_ok('wan', [{ id: 'imagem', estado: 'instalado' }])).toBe(false)
  })
})
