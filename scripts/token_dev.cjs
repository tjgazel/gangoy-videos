// endurecer-app · 4.4 (D5/D6) · Token de sessão do `npm run dev`.
'use strict'

const { randomBytes } = require('node:crypto')

function gerar_token() {
  return randomBytes(32).toString('hex')
}

// Plugin do Vite: injeta `<meta name="gangoy-token">` no index.html só no dev server (apply: 'serve').
// Sem token não injeta nada (o build nunca carrega token).
function plugin_meta_token(token) {
  return {
    name: 'gangoy-meta-token',
    apply: 'serve',
    transformIndexHtml() {
      if (!token) return undefined
      return [{ tag: 'meta', attrs: { name: 'gangoy-token', content: token }, injectTo: 'head' }]
    },
  }
}

module.exports = { gerar_token, plugin_meta_token }
