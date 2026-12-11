// vozes-ampliadas · 1.4 (D3) · Leitura das fichas das vozes padrão (fontes.json) e do WAV de cada uma.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { caminho_amostra_voz_padrao, ler_fontes_vozes_padrao } from '../../../backend/voz/fontes_vozes_padrao'

let pasta: string
const WAV = Buffer.from('RIFF-falso-wav')
const sha = createHash('sha256').update(WAV).digest('hex')
const ficha = {
  fonte: 'Kokoro',
  licenca: 'Apache-2.0',
  link: 'https://huggingface.co/hexgrad/Kokoro-82M',
  voz_origem: 'pf_dora',
  transcricao: 'Texto de exemplo.',
  sha256: sha,
}

beforeEach(() => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'vozes_padrao_'))
  fs.mkdirSync(path.join(pasta, 'amostras'))
})
afterEach(() => fs.rmSync(pasta, { recursive: true, force: true }))

function gravar_fontes(conteudo: unknown): void {
  fs.writeFileSync(path.join(pasta, 'fontes.json'), JSON.stringify(conteudo))
}

describe('ler_fontes_vozes_padrao', () => {
  it('lê a ficha válida e resolve o WAV existente', () => {
    gravar_fontes({ ana: ficha })
    fs.writeFileSync(path.join(pasta, 'amostras', 'ana.wav'), WAV)
    const r = ler_fontes_vozes_padrao(pasta)
    expect(r.ana).toEqual(ficha)
    expect(caminho_amostra_voz_padrao(pasta, 'ana')).toBe(path.join(pasta, 'amostras', 'ana.wav'))
  })

  it('fontes.json vazio ({}) dá mapa vazio', () => {
    gravar_fontes({})
    expect(ler_fontes_vozes_padrao(pasta)).toEqual({})
  })

  it('ficha inválida (campo faltando) lança erro com a chave', () => {
    const { link: _l, ...sem_link } = ficha
    gravar_fontes({ ana: sem_link })
    fs.writeFileSync(path.join(pasta, 'amostras', 'ana.wav'), WAV)
    expect(() => ler_fontes_vozes_padrao(pasta)).toThrow(/ana/)
  })

  it('WAV ausente lança erro com a chave', () => {
    gravar_fontes({ ana: ficha })
    expect(() => ler_fontes_vozes_padrao(pasta)).toThrow(/ana.*wav/i)
  })

  it('sha256 diferente do WAV lança erro', () => {
    gravar_fontes({ ana: { ...ficha, sha256: 'a'.repeat(64) } })
    fs.writeFileSync(path.join(pasta, 'amostras', 'ana.wav'), WAV)
    expect(() => ler_fontes_vozes_padrao(pasta)).toThrow(/sha256/)
  })

  it('fontes.json ausente lança erro', () => {
    expect(() => ler_fontes_vozes_padrao(pasta)).toThrow(/fontes\.json/)
  })
})
