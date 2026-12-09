<script setup lang="ts">
// Rail de navegação (64 px): marca, destinos Projetos, Referências, Sistema, Jobs e Configurações e alternar tema no rodapé.
import { mdiBookOpenVariant, mdiBriefcase, mdiCog, mdiFormatListChecks, mdiVideoOutline, mdiWeatherNight, mdiWeatherSunny, mdiWrench } from '@mdi/js'
import { computed } from 'vue'
import { useTemaStore } from '../stores/tema'

const tema = useTemaStore()
const rotulo_tema = computed(() => (tema.atual === 'claro' ? 'Usar tema escuro' : 'Usar tema claro'))

async function alterar() {
  try {
    await tema.alternar()
  } catch (erro) {
    // API fora do ar: o tema não persiste; o usuário ainda vê o estado local.
    console.error('Falha ao alternar o tema:', erro)
  }
}
</script>

<template>
  <v-navigation-drawer rail :rail-width="64" permanent data-testid="rail">
    <div class="d-flex justify-center py-3">
      <v-icon :icon="mdiVideoOutline" size="28" color="primary" aria-label="Gangoy Vídeos" />
    </div>
    <v-divider />
    <v-list nav density="comfortable">
      <v-list-item
        :prepend-icon="mdiBriefcase"
        title="Projetos"
        aria-label="Projetos"
        :to="{ path: '/projetos' }"
        data-testid="rail-projetos"
      />
      <v-list-item
        :prepend-icon="mdiBookOpenVariant"
        title="Referências"
        aria-label="Referências"
        :to="{ path: '/referencias' }"
        data-testid="rail-referencias"
      />
      <v-list-item
        :prepend-icon="mdiWrench"
        title="Sistema"
        aria-label="Sistema"
        :to="{ path: '/sistema' }"
        data-testid="rail-sistema"
      />
      <v-list-item
        :prepend-icon="mdiFormatListChecks"
        title="Jobs"
        aria-label="Jobs"
        :to="{ path: '/jobs' }"
        data-testid="rail-jobs"
      />
      <v-list-item
        :prepend-icon="mdiCog"
        title="Configurações"
        aria-label="Configurações"
        :to="{ path: '/configuracoes' }"
        data-testid="rail-configuracoes"
      />
    </v-list>
    <template #append>
      <div class="d-flex justify-center pb-3">
        <v-btn
          variant="text"
          :icon="tema.atual === 'claro' ? mdiWeatherNight : mdiWeatherSunny"
          :title="rotulo_tema"
          :aria-label="rotulo_tema"
          data-testid="alternar-tema"
          @click="alterar"
        />
      </div>
    </template>
  </v-navigation-drawer>
</template>
