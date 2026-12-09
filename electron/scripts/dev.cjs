// endurecer-app · 4.4 (D6) · `npm run dev`: gera o token e sobe API + Electron com o mesmo GANGOY_TOKEN.
// migrar-workspace · 4.1 (D7): `node electron/scripts/dev.cjs --api` roda a API e a sobe de novo quando sai com 75.
'use strict'

const { spawn } = require('node:child_process')
const { gerar_token } = require('./token_dev.cjs')
const { deve_reiniciar } = require('./reinicio_api.cjs')

process.env.GANGOY_TOKEN = process.env.GANGOY_TOKEN || gerar_token()

if (process.argv.includes('--api')) {
  let ultimo_reinicio_ms
  const subir = () => {
    const api = spawn('tsx backend/nucleo/servidor.ts', { shell: true, stdio: 'inherit', env: process.env })
    api.on('exit', (codigo) => {
      const agora = Date.now()
      if (deve_reiniciar(codigo ?? 0, ultimo_reinicio_ms, agora)) {
        ultimo_reinicio_ms = agora
        subir()
      } else {
        if (codigo === 75) console.error('[api] saiu com 75 de novo em menos de 2 s; não reinicia.')
        process.exit(codigo ?? 0)
      }
    })
  }
  subir()
} else {
  const comando =
    'concurrently -k -n api,ui -c green,blue "node electron/scripts/dev.cjs --api" "node electron/scripts/electron-clean.cjs electron-vite dev"'

  const filho = spawn(comando, { shell: true, stdio: 'inherit', env: process.env })
  filho.on('exit', (codigo) => process.exit(codigo ?? 0))
}
