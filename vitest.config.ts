import path from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// Dois projetos: 'node' (lógica de backend) e 'ui' (componentes Vue em happy-dom).
// '@' → frontend/src (mesmo alias do renderer no electron.vite.config.ts; usado pelo kit shadcn-vue).
const alias = {
  '@compartilhado': path.resolve(__dirname, 'compartilhado'),
  '@': path.resolve(__dirname, 'frontend/src'),
}

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['testes/**/*.test.ts'],
          exclude: ['testes/ui/**', '**/node_modules/**'],
        },
      },
      {
        extends: true,
        plugins: [vue()],
        test: {
          name: 'ui',
          environment: 'happy-dom',
          include: ['testes/ui/**/*.test.ts'],
          setupFiles: ['testes/ui/setup.ts'],
          server: { deps: { inline: ['vuetify'] } },
        },
      },
    ],
  },
})
