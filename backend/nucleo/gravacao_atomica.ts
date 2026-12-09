// permissao-na-origem · D1 · Escrita atômica no próprio workspace.
// A ferramenta (ffmpeg, Python) grava `<nome>.tmp.<ext>` ao lado do destino e o Node renomeia para
// o nome final só quando ela termina sem erro e sem cancelamento. Em falha ou cancelamento, apaga
// o `.tmp` e preserva o arquivo final anterior.
import { existsSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'
import { ErroOperacional } from './erros'

// `video_final.mp4` -> `video_final.tmp.mp4` (a extensão fica no fim: o ffmpeg a usa para o formato).
export function caminho_tmp(destino: string): string {
  const extensao = path.extname(destino)
  return `${destino.slice(0, destino.length - extensao.length)}.tmp${extensao}`
}

export async function gravar_atomico<T>(
  destino: string,
  fn: (caminho_tmp: string) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  const tmp = caminho_tmp(destino)
  rmSync(tmp, { force: true })
  try {
    const resultado = await fn(tmp)
    if (signal?.aborted) throw new Error('operação cancelada')
    if (!existsSync(tmp)) {
      throw new ErroOperacional(
        `A ferramenta terminou, mas ${path.basename(destino)} não foi criado.`,
        'Confira a saída da ferramenta e tente novamente.',
      )
    }
    renameSync(tmp, destino)
    return resultado
  } finally {
    try {
      rmSync(tmp, { force: true })
    } catch {
      /* temporário */
    }
  }
}
