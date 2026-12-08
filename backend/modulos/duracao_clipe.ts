// video-ken-burns · design D-2 · Duração do clipe de uma cena.
// `duracao_clipe = limitar(audio ? duracao_wav_s(wav) : duracao_cena_s, 3, max)` (max 6 por padrão; o Ken Burns passa o máximo da faixa), arredondada a 0,1 s.
// A duração do WAV vem do cabeçalho RIFF (sem ffprobe); lê só os primeiros 64 KB do arquivo.
import { closeSync, openSync, readSync } from 'node:fs'

const LIMITE_LEITURA = 64 * 1024
export const CLIPE_MIN_S = 3
export const CLIPE_MAX_S = 6

// Duração em segundos a partir do cabeçalho RIFF/WAVE (`byte_rate` do chunk `fmt ` e tamanho do
// chunk `data`). Devolve `null` se o buffer não for um WAV legível.
export function duracao_wav_s(buffer: Buffer): number | null {
  if (buffer.length < 12) return null
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null
  let byte_rate = 0
  let posicao = 12
  while (posicao + 8 <= buffer.length) {
    const id = buffer.toString('ascii', posicao, posicao + 4)
    const tamanho = buffer.readUInt32LE(posicao + 4)
    if (id === 'fmt ') {
      if (posicao + 8 + 12 > buffer.length) return null
      byte_rate = buffer.readUInt32LE(posicao + 8 + 8)
    } else if (id === 'data') {
      if (byte_rate <= 0) return null
      return tamanho / byte_rate
    }
    // Chunks têm tamanho par (preenchimento de 1 byte quando ímpar).
    posicao += 8 + tamanho + (tamanho % 2)
  }
  return null
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor))
}

function arredondar_decimo(valor: number): number {
  return Math.round(valor * 10) / 10
}

function ler_inicio(arquivo: string): Buffer | null {
  let fd: number | null = null
  try {
    fd = openSync(arquivo, 'r')
    const buffer = Buffer.alloc(LIMITE_LEITURA)
    const lidos = readSync(fd, buffer, 0, LIMITE_LEITURA, 0)
    return buffer.subarray(0, lidos)
  } catch {
    return null
  } finally {
    if (fd !== null) { try { closeSync(fd) } catch { /* ok */ } }
  }
}

// `caminho_wav` nulo, inexistente ou corrompido → usa `duracao_cena_s`.
export function duracao_clipe(caminho_wav: string | null, duracao_cena_s: number, max: number = CLIPE_MAX_S): number {
  const buffer = caminho_wav ? ler_inicio(caminho_wav) : null
  const do_audio = buffer ? duracao_wav_s(buffer) : null
  const bruta = do_audio !== null && Number.isFinite(do_audio) ? do_audio : duracao_cena_s
  return arredondar_decimo(limitar(bruta, CLIPE_MIN_S, max))
}
