import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Dois projetos: 'node' (lógica de backend e do Electron) e 'ui' (renderer React em happy-dom).
// '@' → frontend/src (mesmo alias do renderer no electron.vite.config.ts e do kit shadcn).
const alias = {
  '@compartilhado': path.resolve(__dirname, 'compartilhado'),
  '@video': path.resolve(__dirname, 'video'),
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
        plugins: [react()],
        test: {
          name: 'ui',
          environment: 'happy-dom',
          include: ['testes/ui/**/*.test.{ts,tsx}'],
          setupFiles: ['testes/ui/setup.ts'],
        },
      },
    ],
  },
})
