<template>
  <v-app data-testid="app">
    <rail-app />
    <topo-app />
    <v-main>
      <router-view />
    </v-main>
    <!-- T-7: diálogo de primeiro uso (C-2); só abre quando o workspace não foi definido. -->
    <PrimeiroUso />
    <!-- Dock de jobs (C-9): v-footer app, fora do <router-view>, permanece em toda rota. -->
    <dock-jobs />
    <!-- Debug Console: só em desenvolvimento -->
    <debug-console v-if="dev" />
  </v-app>
</template>

<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { useTheme } from 'vuetify'
import RailApp from './componentes/rail_app.vue'
import TopoApp from './componentes/topo_app.vue'
import DockJobs from './componentes/dock_jobs.vue'
import DebugConsole from './componentes/debug_console.vue'
import { useTemaStore } from './stores/tema'
import PrimeiroUso from './telas/primeiro_uso.vue'

// Console de debug só existe no modo de desenvolvimento.
const dev = import.meta.env.DEV
const tema = useTemaStore()
const theme = useTheme()

onMounted(() => {
  // API fora do ar: mantém o tema padrão (claro) sem estourar o app.
  tema.carregar().catch(() => {
    /* silencioso: o dashboard mostra a API ausente */
  })
})

// Tema do store → Vuetify: aplica imediatamente e sempre que alternar.
watch(
  () => tema.atual,
  (novo) => {
    // A API persiste 'claro'/'escuro'; o Vuetify usa os temas do estúdio.
    theme.change(novo === 'claro' ? 'estudio_claro' : 'estudio_escuro')
  },
  { immediate: true },
)
</script>