// Runner do electron-vite (dev/preview) — cross-platform, sem caminhos absolutos.
//
// Uso:  node electron/scripts/electron-clean.cjs electron-vite dev|preview
//
// O que ele faz:
//   1) Define NO_SANDBOX=1 (se ainda não definido). Por quê: na sandbox do Windows,
//      o Electron falha ao iniciar dentro de árvores com ACL restritiva (medido
//      2026-10-23: `--version` sai com exit 3 sem a flag e funciona com ela; em
//      árvore limpa funciona com ou sem). Em dev não dependemos da sandbox.
//   2) Aceita override manual: ELECTRON_EXEC_PATH (apenas se o arquivo existir;
//      caso contrário o electron-vite resolve o electron do projeto).
//   3) Roda a CLI do electron-vite via node (evita o shim .cmd do Windows).
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const root = path.join(__dirname, '..', '..')

if (process.env.NO_SANDBOX === undefined || process.env.NO_SANDBOX === '') {
  process.env.NO_SANDBOX = '1'
}

const manual = process.env.ELECTRON_EXEC_PATH
if (manual && !fs.existsSync(manual)) {
  console.warn('[electron-clean] $ELECTRON_EXEC_PATH não existe (%s); ignorando', manual)
  delete process.env.ELECTRON_EXEC_PATH
} else if (!manual) {
  delete process.env.ELECTRON_EXEC_PATH // electron-vite resolve o electron do projeto
}

const [cmd] = process.argv.slice(2)
if (cmd !== 'electron-vite') {
  console.error('uso: node electron/scripts/electron-clean.cjs electron-vite dev|preview')
  process.exit(1)
}

// Entrada JS da CLI (evita o shim .cmd); funciona em qualquer SO.
const evPkg = require(require.resolve('electron-vite/package.json', { paths: [root] }))
const binRel = typeof evPkg.bin === 'string' ? evPkg.bin : Object.values(evPkg.bin)[0]
const entry = path.join(root, 'node_modules', 'electron-vite', binRel)

const r = spawnSync(process.execPath, [entry, ...process.argv.slice(3)], { stdio: 'inherit', cwd: root })
process.exit(r.status === null ? 1 : r.status)
