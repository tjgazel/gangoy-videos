// endurecer-app · 4.4 (D5/D6) · Token do `npm run dev`: gerador e plugin Vite da meta tag.
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const requerer = createRequire(import.meta.url)
const { gerar_token, plugin_meta_token } = requerer('../../electron/scripts/token_dev.cjs') as {
  gerar_token: () => string
  plugin_meta_token: (token?: string) => {
    name: string
    apply: string
    transformIndexHtml: () => Array<{ tag: string; attrs: Record<string, string>; injectTo: string }> | undefined
  }
}

describe('token_dev', () => {
  it('gerar_token devolve 64 hex e muda a cada chamada', () => {
    const a = gerar_token()
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(gerar_token()).not.toBe(a)
  })

  it('o plugin só vale no dev server (apply: serve)', () => {
    expect(plugin_meta_token('abc').apply).toBe('serve')
  })

  it('com token, transformIndexHtml injeta a meta no head', () => {
    const tags = plugin_meta_token('abc').transformIndexHtml()
    expect(tags).toEqual([
      { tag: 'meta', attrs: { name: 'gangoy-token', content: 'abc' }, injectTo: 'head' },
    ])
  })

  it('sem token, não injeta nada', () => {
    expect(plugin_meta_token('').transformIndexHtml()).toBeUndefined()
    expect(plugin_meta_token(undefined).transformIndexHtml()).toBeUndefined()
  })
})
