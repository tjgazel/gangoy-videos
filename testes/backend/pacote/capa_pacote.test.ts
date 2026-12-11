// pacote-publicacao · 4.3 · Funções puras da capa (D7): prompt do fundo, semente e assinatura.
import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { MARCA_PADRAO } from '../../../compartilhado/contratos/canal'
import { pasta_episodio } from '../../../backend/nucleo/caminhos'
import { assinatura_capa, NEGATIVO_CAPA, prompt_fundo_capa, semente_capa, SUFIXO_SEM_TEXTO } from '../../../backend/pacote/capa_pacote'

describe('pasta_episodio', () => {
  it('fica em projetos/<alias>/episodio_<n>', () => {
    expect(pasta_episodio('/ws', 'serie', 3)).toBe(path.join('/ws', 'projetos', 'serie', 'episodio_3'))
  })
})

describe('prompt_fundo_capa', () => {
  it('junta o prompt, o estilo do visual e o sufixo sem texto, nessa ordem', () => {
    const p = prompt_fundo_capa('um farol na tempestade.', 'flat 2d illustration')
    expect(p).toBe(`um farol na tempestade, flat 2d illustration, ${SUFIXO_SEM_TEXTO}`)
    expect(SUFIXO_SEM_TEXTO).toMatch(/no text/)
  })
  it('sem estilo, só o prompt e o sufixo', () => {
    expect(prompt_fundo_capa('farol', null)).toBe(`farol, ${SUFIXO_SEM_TEXTO}`)
  })
  it('o negativo padrão proíbe texto', () => {
    expect(NEGATIVO_CAPA).toMatch(/text/)
    expect(NEGATIVO_CAPA).toMatch(/letters/)
    expect(NEGATIVO_CAPA).toMatch(/watermark/)
  })
})

describe('semente_capa', () => {
  it('é estável e muda com a variação', () => {
    expect(semente_capa('p1', 1, 0)).toBe(semente_capa('p1', 1, 0))
    expect(semente_capa('p1', 1, 0)).not.toBe(semente_capa('p1', 1, 1))
    expect(semente_capa('p1', 1, 0)).not.toBe(semente_capa('p1', 2, 0))
    expect(Number.isSafeInteger(semente_capa('p1', 1, 0))).toBe(true)
  })
})

describe('assinatura_capa', () => {
  const base = { prompt: 'farol', variacao: 0, texto: 'TEXTO', marca: MARCA_PADRAO }
  it('é estável', () => {
    expect(assinatura_capa(base)).toBe(assinatura_capa({ ...base }))
  })
  it('muda com prompt, variação, texto e marca', () => {
    const a = assinatura_capa(base)
    expect(assinatura_capa({ ...base, prompt: 'outro' })).not.toBe(a)
    expect(assinatura_capa({ ...base, variacao: 1 })).not.toBe(a)
    expect(assinatura_capa({ ...base, texto: 'OUTRO' })).not.toBe(a)
    expect(assinatura_capa({ ...base, marca: { ...MARCA_PADRAO, cor_destaque: '#000000' } })).not.toBe(a)
    expect(assinatura_capa({ ...base, marca: { ...MARCA_PADRAO, logo: 'canais/x/logo.png' } })).not.toBe(a)
  })
})
