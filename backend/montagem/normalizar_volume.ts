// narracao-primeiro 6.2 · Normalização de volume do vídeo final (render-remotion "Volume normalizado").
// loudnorm do ffmpeg em duas passagens: 1ª mede (`print_format=json`, sem gravar nada), 2ª aplica
// com os valores medidos (`linear=true`) e copia o vídeo sem recodificar. Alvo: -14 LUFS, pico -1 dBTP.
import { ErroOperacional } from '../nucleo/erros'
import type { ExecutarFfmpeg } from '../nucleo/executar_ffmpeg'

export const LUFS_ALVO = -14
export const PICO_ALVO_DB = -1
const LRA_ALVO = 11
const FILTRO_BASE = `loudnorm=I=${LUFS_ALVO}:TP=${PICO_ALVO_DB}:LRA=${LRA_ALVO}`

export interface ResultadoNormalizacao {
  // Loudness integrada medida pelo loudnorm na 2ª passagem (arquivo final); null quando o áudio é só silêncio.
  lufs: number | null
}

interface Medicao {
  input_i: string
  input_tp: string
  input_lra: string
  input_thresh: string
  target_offset: string
  output_i?: string
}

// Último bloco `{ ... }` impresso pelo loudnorm no stderr (as linhas vêm soltas, com o prefixo
// `[Parsed_loudnorm_0 @ ...]` numa linha própria).
function ler_medicao(linhas: string[]): Medicao {
  const texto = linhas.join('\n')
  const fim = texto.lastIndexOf('}')
  const inicio = fim >= 0 ? texto.lastIndexOf('{', fim) : -1
  if (inicio < 0) {
    throw new ErroOperacional(
      'O ffmpeg não devolveu a medição do loudnorm.',
      'Confira se o vídeo tem faixa de áudio e veja o log da API.',
    )
  }
  try {
    return JSON.parse(texto.slice(inicio, fim + 1)) as Medicao
  } catch {
    throw new ErroOperacional('A medição do loudnorm veio ilegível.', 'Veja o log da API e tente de novo.')
  }
}

const finito = (valor: string | undefined): boolean => valor !== undefined && Number.isFinite(Number(valor))

export async function normalizar_volume(
  executar: ExecutarFfmpeg,
  entrada: string,
  saida: string,
  opcoes: { signal?: AbortSignal } = {},
): Promise<ResultadoNormalizacao> {
  const { signal } = opcoes

  const medidas: string[] = []
  await executar(
    ['-hide_banner', '-nostats', '-i', entrada, '-vn', '-af', `${FILTRO_BASE}:print_format=json`, '-f', 'null', '-'],
    { signal, ao_stderr_linha: (linha) => medidas.push(linha) },
  )
  const m = ler_medicao(medidas)
  if (!finito(m.input_i) || !finito(m.input_tp) || !finito(m.input_lra) || !finito(m.input_thresh) || !finito(m.target_offset)) {
    // Episódio sem fala: não há volume para normalizar. Copia o arquivo como está e não informa LUFS.
    await executar(['-y', '-hide_banner', '-nostats', '-i', entrada, '-c', 'copy', saida], { signal })
    return { lufs: null }
  }

  const filtro =
    `${FILTRO_BASE}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true:print_format=json`
  const aplicadas: string[] = []
  await executar(
    // `-ar 48000`: o loudnorm reamostra internamente para 192 kHz; devolve ao padrão do vídeo.
    ['-y', '-hide_banner', '-nostats', '-i', entrada, '-af', filtro, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', saida],
    { signal, ao_stderr_linha: (linha) => aplicadas.push(linha) },
  )
  const depois = ler_medicao(aplicadas)
  // output_i é a loudness do resultado; sem ela (não deveria), cai no alvo.
  const lufs = finito(depois.output_i) ? Number(depois.output_i) : LUFS_ALVO
  return { lufs }
}
