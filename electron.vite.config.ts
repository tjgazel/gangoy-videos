// Pipeline do electron-vite: main (app/main), preload (app/preload) e renderer (frontend/).
// Os entradas ficam fora da convenção `src/...` do electron-vite, então declaramos
// `build.lib.entry` (main/preload) e `build.rollupOptions.input` (renderer).
// Saída normalizada em `out/` (main: out/main/index.js, preload: out/preload/index.js,
// renderer: out/renderer/index.html) — o "main" do package.json aponta para out/main/index.js.
import path from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { plugin_meta_token } from './scripts/token_dev.cjs'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/main',
      // 'api' é a entrada do utilityProcess (out/main/api.js); o main a forka (D9).
      lib: {
        entry: {
          index: path.join(__dirname, 'app/main/index.ts'),
          api: path.join(__dirname, 'backend/entrada_electron.ts'),
        },
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/preload',
      lib: { entry: path.join(__dirname, 'app/preload/index.ts') },
    },
  },
  renderer: {
    root: 'frontend',
    // tailwindcss(): Tailwind v4 das telas novas (estudio.css importa sem preflight, D1).
    plugins: [vue(), tailwindcss(), plugin_meta_token(process.env.GANGOY_TOKEN)],
    // Porta fixa: a origem do dev server entra na lista de origens permitidas da API.
    server: { port: 5173, strictPort: true },
    // '@' → frontend/src (padrão do shadcn-vue, D2).
    resolve: {
      alias: {
        '@compartilhado': path.join(__dirname, 'compartilhado'),
        '@': path.join(__dirname, 'frontend/src'),
      },
    },
    build: {
      // Caminho absoluto: o electron-vite resolve outDir relativo ao cwd, não à raiz 'frontend'.
      outDir: path.join(__dirname, 'out/renderer'),
      rollupOptions: { input: path.join(__dirname, 'frontend/index.html') },
    },
  },
})
