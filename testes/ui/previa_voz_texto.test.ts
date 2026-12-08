// voz-provedores · 2.3 · Cache de prévia por voz e texto (design D4; spec telas-projeto, "Reprodução da prévia").
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { limpar_cache_previas, tocar_previa } from '../../frontend/src/componentes/voz/previa_voz'
import { previa_voz } from '../../frontend/src/api'

vi.mock('../../frontend/src/api', () => ({ previa_voz: vi.fn() }))

// Áudio falso: registra a ordem de pause/play e o src tocado.
const eventos: string[] = []
class AudioFalso {
  src = ''
  pause(): void { eventos.push(`pause:${this.src}`) }
  play(): Promise<void> { eventos.push(`play:${this.src}`); return Promise.resolve() }
}

let contador = 0
beforeEach(() => {
  limpar_cache_previas()
  vi.clearAllMocks()
  eventos.length = 0
  contador = 0
  ;(globalThis as unknown as { Audio: unknown }).Audio = AudioFalso
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++contador}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  vi.mocked(previa_voz).mockResolvedValue(new Blob(['wav'], { type: 'audio/wav' }))
})

describe('cache da prévia', () => {
  it('mesma voz e mesma frase chamam a API uma vez só e tocam nas duas', async () => {
    await tocar_previa('kokoro/pf_dora')
    await tocar_previa('kokoro/pf_dora')
    expect(previa_voz).toHaveBeenCalledTimes(1)
    expect(eventos.filter((e) => e.startsWith('play:'))).toEqual(['play:blob:1', 'play:blob:1'])
  })

  it('mesma voz com outra frase chama a API de novo, e a frase repetida vem do cache', async () => {
    await tocar_previa('eleven/abc123', 'Frase A')
    await tocar_previa('eleven/abc123', 'Frase A')
    await tocar_previa('eleven/abc123', 'Frase B')
    expect(previa_voz).toHaveBeenCalledTimes(2)
    expect(previa_voz).toHaveBeenNthCalledWith(1, 'eleven/abc123', 'Frase A')
    expect(previa_voz).toHaveBeenNthCalledWith(2, 'eleven/abc123', 'Frase B')
  })

  it('sem texto não usa o texto: a API recebe só a voz', async () => {
    await tocar_previa('kokoro/pf_dora')
    expect(previa_voz).toHaveBeenCalledWith('kokoro/pf_dora')
  })

  it('id legado e id qualificado são a mesma voz no cache', async () => {
    await tocar_previa('pf_dora')
    await tocar_previa('kokoro/pf_dora')
    expect(previa_voz).toHaveBeenCalledTimes(1)
  })

  it('voz misturada com ":" não colide com outra voz + texto', async () => {
    await tocar_previa('kokoro/pf_dora:60+if_sara:40')
    await tocar_previa('kokoro/pf_dora', '60+if_sara:40')
    expect(previa_voz).toHaveBeenCalledTimes(2)
  })

  it('limpar o cache libera as URLs e faz a próxima prévia chamar a API', async () => {
    await tocar_previa('kokoro/pf_dora')
    limpar_cache_previas()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1')
    await tocar_previa('kokoro/pf_dora')
    expect(previa_voz).toHaveBeenCalledTimes(2)
  })
})

describe('troca de áudio', () => {
  it('tocar a prévia de B para a de A antes de B começar', async () => {
    await tocar_previa('kokoro/pf_dora')
    await tocar_previa('kokoro/pm_alex')
    expect(eventos).toEqual(['pause:', 'play:blob:1', 'pause:blob:1', 'play:blob:2'])
  })
})
