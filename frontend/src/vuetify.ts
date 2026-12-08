// Configuração do Vuetify 3: componentes globais, diretivas, locale pt-BR e temas do estúdio.
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { pt } from 'vuetify/locale'
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'

export function criar_vuetify() {
  return createVuetify({
    components,
    directives,
    icons: {
      // Conjunto MDI como SVG (sem depender de fonte web/fonte CDN):
      // habilita os ícones de '@mdi/js' (ex.: mdiWeatherNight) no :icon.
      defaultSet: 'mdi',
      aliases,
      sets: { mdi },
    },
    locale: {
      locale: 'pt',
      fallback: 'en',
      messages: { pt },
    },
    // Defaults globais do estúdio (design-estudio): botões sem caixa alta, cantos de 10 px, densidade compacta.
    defaults: {
      global: { density: 'compact' },
      VBtn: { class: 'text-none', rounded: 'lg' },
      VCard: { rounded: 'lg', flat: true },
      VChip: { size: 'small' },
    },
    theme: {
      defaultTheme: 'estudio_escuro',
      themes: {
        // Tema padrão: fundo quase preto, superfícies em degraus, âmbar como primária.
        estudio_escuro: {
          dark: true,
          colors: {
            primary: '#F5A524',
            secondary: '#22D3EE',
            background: '#0E0F13',
            surface: '#16181E',
            'surface-variant': '#1E2129',
            'surface-bright': '#1E2129',
            success: '#34D399',
            warning: '#FBBF24',
            error: '#F87171',
            'on-surface': '#E7E9EE',
          },
        },
        // Tema claro opcional: mesma família de cores, com âmbar mais escuro para contraste sobre branco.
        estudio_claro: {
          dark: false,
          colors: {
            primary: '#B7791F',
            secondary: '#0E7490',
            background: '#F6F7F9',
            surface: '#FFFFFF',
            'surface-variant': '#EEF0F3',
            'surface-bright': '#FFFFFF',
            success: '#047857',
            warning: '#B45309',
            error: '#B91C1C',
            'on-surface': '#1B1E26',
          },
        },
      },
    },
  })
}
