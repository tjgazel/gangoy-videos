// Ponto de entrada do renderer (Vue + Vuetify + Pinia + router).
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { criar_vuetify } from './vuetify'
import { roteador } from './router'
import App from './App.vue'

// Estilos locais (sem CDN): necessário para o app funcionar sem internet.
// Ícones vêm do conjunto SVG (vuetify/iconsets/mdi-svg + @mdi/js), sem fonte.
// Fontes locais (Inter e JetBrains Mono): o Vite empacota os .woff2 no build.
import '@fontsource-variable/inter'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
// estudio-base · 4.3 · D6 · Fontes dos títulos da marca (peso 400). Famílias CSS em `lib/fontes.ts`.
import '@fontsource/bebas-neue/400.css'
import '@fontsource/oswald/400.css'
import '@fontsource/playfair-display/400.css'
import '@fontsource/cinzel/400.css'

import 'vuetify/styles'
import './estilos.css'
import './estilos/tokens.css'
// Telas novas (Tailwind v4 + tema shadcn-vue), depois do Vuetify (estudio-base, D1).
import './estilos/estudio.css'

const app = createApp(App)
app.use(createPinia())
app.use(criar_vuetify())
app.use(roteador)
app.mount('#app')
