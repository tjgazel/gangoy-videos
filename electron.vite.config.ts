// Pipeline do electron-vite: main (electron/main), preload (electron/preload) e renderer (frontend/).
// Os entradas ficam fora da convenção `src/...` do electron-vite, então declaramos
// `build.lib.entry` (main/preload) e `build.rollupOptions.input` (renderer).
// Saída normalizada em `out/` (main: out/main/index.js, preload: out/preload/index.js,
// renderer: out/renderer/index.html) — o "main" do package.json aponta para out/main/index.js.
import path from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { plugin_meta_token } from './electron/scripts/token_dev.cjs'

export default defineConfig({
  main: {
    // @remotion/bundler é devDependency (só o dev usa, para empacotar video/ na hora): fica externo,
    // senão o build do main tenta empacotar o webpack/lightningcss dele.
    plugins: [externalizeDepsPlugin({ include: ['@remotion/bundler'] })],
    build: {
      outDir: 'out/main',
      // 'api' é a entrada do utilityProcess (out/main/api.js); o main a forka (D9).
      lib: {
        entry: {
          index: path.join(__dirname, 'electron/main/index.ts'),
          api: path.join(__dirname, 'electron/api/entrada_api.ts'),
        },
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out/preload',
      lib: { entry: path.join(__dirname, 'electron/preload/index.ts') },
    },
  },
  renderer: {
    root: 'frontend',
    // react(): renderer React; tailwindcss(): Tailwind v4 (tema.css, com preflight).
    plugins: [react(), tailwindcss(), plugin_meta_token(process.env.GANGOY_TOKEN)],
    // Porta fixa: a origem do dev server entra na lista de origens permitidas da API.
    server: { port: 5173, strictPort: true },
    // '@' → frontend/src (padrão do shadcn).
    resolve: {
      alias: {
        '@compartilhado': path.join(__dirname, 'compartilhado'),
        // Composição do Remotion (preview com @remotion/player).
        '@video': path.join(__dirname, 'video'),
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
