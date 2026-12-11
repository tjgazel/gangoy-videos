// vozes-ampliadas · 5.2 · O pacote real `banco/vozes_padrao` bate com as clonadas da lista (D3).
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { VOZES_PADRAO } from '../../../compartilhado/contratos/vozes_padrao'
import { caminho_amostra_voz_padrao, ler_fontes_vozes_padrao } from '../../../backend/voz/fontes_vozes_padrao'

const DIR = path.resolve(__dirname, '../../../banco/vozes_padrao')
const clonadas = VOZES_PADRAO.filter((v) => v.tipo === 'clonada')

// WAV PCM: lê o cabeçalho (canais, taxa, bits) e calcula a duração pelo tamanho do bloco `data`.
function ler_wav(arq: string) {
  const b = fs.readFileSync(arq)
  expect(b.toString('ascii', 0, 4)).toBe('RIFF')
  let pos = 12
  let fmt: { canais: number; taxa: number; bits: number } | null = null
  let dados = -1
  while (pos + 8 <= b.length) {
    const id = b.toString('ascii', pos, pos + 4)
    const tam = b.readUInt32LE(pos + 4)
    if (id === 'fmt ') fmt = { canais: b.readUInt16LE(pos + 10), taxa: b.readUInt32LE(pos + 12), bits: b.readUInt16LE(pos + 22) }
    if (id === 'data') { dados = tam; break }
    pos += 8 + tam + (tam % 2)
  }
  expect(fmt).not.toBeNull()
  expect(dados).toBeGreaterThan(0)
  const f = fmt!
  return { ...f, segundos: dados / (f.taxa * f.canais * (f.bits / 8)) }
}

describe('pacote de vozes padrão', () => {
  const fichas = ler_fontes_vozes_padrao(DIR)

  it('lista 10 clonadas', () => {
    expect(clonadas).toHaveLength(10)
  })

  it('toda clonada da lista tem ficha válida (hash conferido pelo leitor), Kokoro-82M e Apache-2.0', () => {
    for (const v of clonadas) {
      const f = fichas[v.chave]
      expect(f, v.chave).toBeDefined()
      expect(f!.fonte).toBe('Kokoro-82M')
      expect(f!.licenca).toBe('Apache-2.0')
      expect(f!.transcricao.length).toBeGreaterThan(20)
    }
  })

  it('o WAV de cada clonada é mono, 24 kHz, 16 bits e dura de 8 a 15 s', () => {
    for (const v of clonadas) {
      const w = ler_wav(caminho_amostra_voz_padrao(DIR, v.chave))
      expect([w.canais, w.taxa, w.bits], v.chave).toEqual([1, 24000, 16])
      expect(w.segundos, v.chave).toBeGreaterThanOrEqual(8)
      expect(w.segundos, v.chave).toBeLessThanOrEqual(15)
    }
  })

  it('cada voz do Kokoro serve a uma só voz padrão', () => {
    const origens = clonadas.map((v) => fichas[v.chave]!.voz_origem)
    expect(new Set(origens).size).toBe(origens.length)
  })

  it('nenhuma ficha sobra sem voz clonada na lista', () => {
    const chaves = new Set(clonadas.map((v) => v.chave))
    expect(Object.keys(fichas).filter((k) => !chaves.has(k))).toEqual([])
  })
})
