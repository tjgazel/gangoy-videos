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

import 'vuetify/styles'
import './estilos.css'
import './estilos/tokens.css'

const app = createApp(App)
app.use(createPinia())
app.use(criar_vuetify())
app.use(roteador)
app.mount('#app')
