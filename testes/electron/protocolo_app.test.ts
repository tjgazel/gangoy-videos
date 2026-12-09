// endurecer-app · 5.4 · Protocolo app://gangoy para o renderer empacotado (D4).
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { net as NetElectron, protocol as ProtocolElectron } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import {
  ESQUEMAS_PRIVILEGIADOS,
  registrar_protocolo_app,
  resolver_arquivo_protocolo,
  type DepsProtocoloApp,
} from '../../electron/main/protocolo_app'

// Só tipos: o main (5.5) injeta `protocol` e `net` reais sem adaptador.
export type _DepsReaisCompativeis = { protocol: typeof ProtocolElectron; net: typeof NetElectron } extends DepsProtocoloApp ? true : never
const _deps_reais: _DepsReaisCompativeis = true
void _deps_reais

describe('registrar_protocolo_app', () => {
  it('serve o arquivo por net.fetch e responde 404 fora da pasta', async () => {
    let handler: ((req: { url: string }) => Response | Promise<Response>) | null = null
    const protocol = { handle: vi.fn((esquema: string, h: typeof handler) => { handler = h }) }
    const net = { fetch: vi.fn(async (_url: string) => new Response('ok')) }
    registrar_protocolo_app(PASTA, { protocol, net })
    expect(protocol.handle.mock.calls[0][0]).toBe('app')
    await handler!({ url: 'app://gangoy/index.html' })
    expect(net.fetch).toHaveBeenCalledWith(pathToFileURL(path.join(PASTA, 'index.html')).toString())
    const recusa = await handler!({ url: 'app://gangoy/../../package.json' })
    expect(recusa.status).toBe(404)
    expect(net.fetch).toHaveBeenCalledTimes(1)
  })

  it('esquema app privilegiado como standard, secure e supportFetchAPI', () => {
    expect(ESQUEMAS_PRIVILEGIADOS).toEqual([
      { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
    ])
  })
})

const PASTA = path.resolve('/app/out/renderer')

describe('resolver_arquivo_protocolo', () => {
  it('resolve index.html', () => {
    expect(resolver_arquivo_protocolo('app://gangoy/index.html', PASTA)).toBe(path.join(PASTA, 'index.html'))
  })

  it('a raiz vira index.html', () => {
    expect(resolver_arquivo_protocolo('app://gangoy/', PASTA)).toBe(path.join(PASTA, 'index.html'))
    expect(resolver_arquivo_protocolo('app://gangoy', PASTA)).toBe(path.join(PASTA, 'index.html'))
  })

  it('resolve arquivo em subpasta e ignora query e hash', () => {
    expect(resolver_arquivo_protocolo('app://gangoy/assets/a.js', PASTA)).toBe(path.join(PASTA, 'assets', 'a.js'))
    expect(resolver_arquivo_protocolo('app://gangoy/assets/a.js?v=1#x', PASTA)).toBe(path.join(PASTA, 'assets', 'a.js'))
  })

  it('decodifica nomes com espaço', () => {
    expect(resolver_arquivo_protocolo('app://gangoy/assets/a%20b.png', PASTA)).toBe(path.join(PASTA, 'assets', 'a b.png'))
  })

  it('recusa caminho que sai da pasta', () => {
    expect(resolver_arquivo_protocolo('app://gangoy/../../package.json', PASTA)).toBeNull()
    expect(resolver_arquivo_protocolo('app://gangoy/%2e%2e/%2e%2e/package.json', PASTA)).toBeNull()
    expect(resolver_arquivo_protocolo('app://gangoy/assets/%2e%2e%2f%2e%2e%2fpackage.json', PASTA)).toBeNull()
    expect(resolver_arquivo_protocolo('app://gangoy/..%5c..%5cpackage.json', PASTA)).toBeNull()
  })

  it('recusa outro host, outro esquema e URL inválida', () => {
    expect(resolver_arquivo_protocolo('app://outro/index.html', PASTA)).toBeNull()
    expect(resolver_arquivo_protocolo('file:///app/out/renderer/index.html', PASTA)).toBeNull()
    expect(resolver_arquivo_protocolo('não é url', PASTA)).toBeNull()
  })
})
