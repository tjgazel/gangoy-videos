// narracao-primeiro · 6.3 · D5 · Servidor estático efêmero para o Chrome do render buscar a mídia.
// Só 127.0.0.1, porta aleatória, prefixo aleatório e só a pasta do projeto: a API principal e o token
// dela não são expostos. Aceita `Range` (o vídeo precisa). Fecha ao fim do render.
import { randomBytes } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'

export interface ServidorMidia {
  /** `http://127.0.0.1:<porta>/<prefixo>` */
  base: string
  /** URL de um arquivo relativo à pasta do projeto (caminho com `/`). */
  url_de(arquivo: string): string
  fechar(): Promise<void>
}

export async function iniciar_servidor_midia(pasta_projeto: string): Promise<ServidorMidia> {
  const raiz = path.resolve(pasta_projeto)
  const prefixo = randomBytes(12).toString('hex')
  const servidor = createServer((req, res) => {
    const recusar = () => void res.writeHead(404).end()
    let relativo: string
    try {
      const caminho = decodeURIComponent((req.url ?? '').split('?')[0])
      if (!caminho.startsWith(`/${prefixo}/`)) return recusar()
      relativo = caminho.slice(prefixo.length + 2)
    } catch {
      return recusar()
    }
    const arquivo = path.resolve(raiz, relativo)
    if (arquivo !== raiz && !arquivo.startsWith(raiz + path.sep)) return recusar()
    let tamanho: number
    try {
      const st = statSync(arquivo)
      if (!st.isFile()) return recusar()
      tamanho = st.size
    } catch {
      return recusar()
    }
    const cabecalhos = { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes' }
    const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    if (faixa && (faixa[1] || faixa[2])) {
      const inicio = faixa[1] ? Number(faixa[1]) : Math.max(0, tamanho - Number(faixa[2]))
      const fim = faixa[1] && faixa[2] ? Math.min(Number(faixa[2]), tamanho - 1) : tamanho - 1
      if (inicio > fim || inicio >= tamanho) {
        return void res.writeHead(416, { ...cabecalhos, 'Content-Range': `bytes */${tamanho}` }).end()
      }
      res.writeHead(206, { ...cabecalhos, 'Content-Range': `bytes ${inicio}-${fim}/${tamanho}`, 'Content-Length': fim - inicio + 1 })
      createReadStream(arquivo, { start: inicio, end: fim }).pipe(res)
      return
    }
    res.writeHead(200, { ...cabecalhos, 'Content-Length': tamanho })
    createReadStream(arquivo).pipe(res)
  })
  await new Promise<void>((ok, falha) => {
    servidor.once('error', falha)
    servidor.listen(0, '127.0.0.1', ok)
  })
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/${prefixo}`
  return {
    base,
    url_de: (arquivo) => `${base}/${arquivo.split(/[\\/]/).map(encodeURIComponent).join('/')}`,
    fechar: () =>
      new Promise<void>((ok) => {
        servidor.close(() => ok())
        servidor.closeAllConnections()
      }),
  }
}
