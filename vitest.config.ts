import path from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// Dois projetos: 'node' (lógica de backend) e 'ui' (componentes Vue em happy-dom).
const alias = { '@compartilhado': path.resolve(__dirname, 'compartilhado') }

export default defineConfig({
  resolve: { alias },
  test: {
    // voz-provedores · 3.1 · Nenhum teste usa a chave real do ElevenLabs (nem vai à rede com ela):
    // quem precisa de chave injeta a sua.
    env: { ELEVENLABS_API_KEY: '' },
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
