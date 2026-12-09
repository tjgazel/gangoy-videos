// endurecer-app · 5.4 · Protocolo app://gangoy para o renderer empacotado (D4).
// Origem única (`app://gangoy`) em vez de `file://` (origem `null`). Recusa caminho fora da pasta.
// Sem importar `electron`: testável em node. O main injeta `protocol` e `net`.
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const ESQUEMA_APP = 'app'
export const HOST_APP = 'gangoy'
export const ORIGEM_APP = `${ESQUEMA_APP}://${HOST_APP}`

// Passar a `protocol.registerSchemesAsPrivileged` antes do `ready`.
export const ESQUEMAS_PRIVILEGIADOS = [
  { scheme: ESQUEMA_APP, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]

// Devolve o caminho do arquivo dentro de `pasta_renderer` ou `null` (outro host, URL inválida
// ou caminho que sai da pasta). A checagem usa o caminho cru, antes de qualquer normalização
// da URL, para que `..` e `%2e%2e` sejam recusados e não "absorvidos" pela raiz.
export function resolver_arquivo_protocolo(url: string, pasta_renderer: string): string | null {
  const prefixo = `${ORIGEM_APP}`
  if (typeof url !== 'string' || !url.toLowerCase().startsWith(prefixo)) return null
  const resto = url.slice(prefixo.length)
  if (resto !== '' && !/^[/?#]/.test(resto)) return null // ex.: app://gangoyx/...
  const cru = resto.split(/[?#]/, 1)[0] ?? ''
  let decodificado: string
  try {
    decodificado = decodeURIComponent(cru)
  } catch {
    return null
  }
  if (decodificado.includes('\0')) return null
  const partes = decodificado.split(/[\\/]+/).filter((p) => p !== '' && p !== '.')
  if (partes.some((p) => p === '..' || p.includes(':'))) return null
  const relativo = partes.length === 0 ? 'index.html' : path.join(...partes)
  const raiz = path.resolve(pasta_renderer)
  const alvo = path.resolve(raiz, relativo)
  const rel = path.relative(raiz, alvo)
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return null
  return alvo
}

export interface DepsProtocoloApp {
  protocol: { handle(esquema: string, handler: (req: { url: string }) => Response | Promise<Response>): void }
  net: { fetch(url: string): Promise<Response> }
}

// Chamar depois do `ready`. Serve os arquivos de `pasta_renderer`; fora dela, 404.
export function registrar_protocolo_app(pasta_renderer: string, deps: DepsProtocoloApp): void {
  deps.protocol.handle(ESQUEMA_APP, (req) => {
    const arquivo = resolver_arquivo_protocolo(req.url, pasta_renderer)
    if (!arquivo) return new Response('Não encontrado.', { status: 404 })
    return deps.net.fetch(pathToFileURL(arquivo).toString())
  })
}
