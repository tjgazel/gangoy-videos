// video-ken-burns · 2.2 · Duração do clipe pelo WAV ou pela duração da cena (design D-2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { duracao_clipe, duracao_wav_s } from '../../../backend/midia/duracao_clipe'

let dir: string

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-duracao-'))
})

afterAll(() => {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

// Monta um WAV PCM mono 16 bits com `segundos` de silêncio (só o cabeçalho + dados zerados).
function montar_wav(segundos: number, taxa = 24000): Buffer {
  const bytes_dados = Math.round(segundos * taxa * 2)
  const b = Buffer.alloc(44 + bytes_dados)
  b.write('RIFF', 0, 'ascii')
  b.writeUInt32LE(36 + bytes_dados, 4)
  b.write('WAVE', 8, 'ascii')
  b.write('fmt ', 12, 'ascii')
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)          // PCM
  b.writeUInt16LE(1, 22)          // mono
  b.writeUInt32LE(taxa, 24)
  b.writeUInt32LE(taxa * 2, 28)   // byte_rate
  b.writeUInt16LE(2, 32)          // block align
  b.writeUInt16LE(16, 34)
  b.write('data', 36, 'ascii')
  b.writeUInt32LE(bytes_dados, 40)
  return b
}

function gravar(nome: string, conteudo: Buffer): string {
  const arquivo = path.join(dir, nome)
  writeFileSync(arquivo, conteudo)
  return arquivo
}

describe('duracao_clipe · duracao_wav_s', () => {
  it('duracao_wav_s lê o cabeçalho RIFF (24 kHz mono 16 bits, 4,2 s → 4.2)', () => {
    expect(duracao_wav_s(montar_wav(4.2))).toBeCloseTo(4.2, 5)
  })

  it('devolve null para buffer que não é WAV', () => {
    expect(duracao_wav_s(Buffer.from('isto não é um wav, apenas texto qualquer sem cabeçalho'))).toBeNull()
    expect(duracao_wav_s(Buffer.alloc(0))).toBeNull()
  })

  it('acha o chunk data depois de um chunk extra (LIST)', () => {
    const wav = montar_wav(2)
    const extra = Buffer.alloc(8 + 4)
    extra.write('LIST', 0, 'ascii')
    extra.writeUInt32LE(4, 4)
    extra.write('INFO', 8, 'ascii')
    const com_extra = Buffer.concat([wav.subarray(0, 36), extra, wav.subarray(36)])
    expect(duracao_wav_s(com_extra)).toBeCloseTo(2, 5)
  })
})

describe('duracao_clipe · duracao_clipe', () => {
  it('áudio de 4,2 s → 4.2', () => {
    expect(duracao_clipe(gravar('a.wav', montar_wav(4.2)), 5)).toBe(4.2)
  })

  it('áudio de 1,5 s sobe para 3 e de 9 s cai para 6', () => {
    expect(duracao_clipe(gravar('curto.wav', montar_wav(1.5)), 5)).toBe(3)
    expect(duracao_clipe(gravar('longo.wav', montar_wav(9)), 5)).toBe(6)
  })

  it('com max 12 (ken_burns), áudio de 9 s fica 9', () => {
    expect(duracao_clipe(gravar('longo12.wav', montar_wav(9)), 5, 12)).toBe(9)
  })

  it('cena sem áudio usa duracao_cena_s (5)', () => {
    expect(duracao_clipe(null, 5)).toBe(5)
    expect(duracao_clipe(path.join(dir, 'nao_existe.wav'), 5)).toBe(5)
  })

  it('WAV corrompido cai na duração da cena', () => {
    expect(duracao_clipe(gravar('ruim.wav', Buffer.from('lixo qualquer que não é RIFF nenhum')), 5)).toBe(5)
  })

  it('lê no máximo 64 KB do arquivo (WAV grande ainda dá a duração do cabeçalho)', () => {
    // 6 s a 24 kHz = ~288 KB de dados; a duração vem do campo de tamanho do chunk data.
    expect(duracao_clipe(gravar('grande.wav', montar_wav(5.5)), 4)).toBe(5.5)
  })
})
