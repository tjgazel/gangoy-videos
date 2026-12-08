<script setup lang="ts">
// Aviso de pronúncia da cena (vozes-gratis 4.3): "ok" discreto (ícone com tooltip), "revisar" em cor de aviso
// com a semelhança e o trecho divergente, "não verificada" discreto; sem checagem (null) não mostra nada.
import { computed } from 'vue'
import type { Cena } from '../../api'

const props = defineProps<{ cena: Cena }>()

const estado = computed(() => props.cena.pronuncia_estado ?? null)
const semelhanca = computed(() => {
  const s = props.cena.pronuncia_semelhanca
  return typeof s === 'number' ? `${Math.round(s * 100)}%` : null
})
const trecho = computed(() => {
  const t = props.cena.pronuncia_trecho
  return t ? `"${t.esperado}" → "${t.ouvido}"` : null
})
</script>

<template>
  <div v-if="estado" class="mt-2" data-testid="pronuncia-cena" :data-estado="estado">
    <v-tooltip v-if="estado === 'ok'" text="Pronúncia ok" location="top">
      <template #activator="{ props: ativador }">
        <v-icon v-bind="ativador" icon="mdi-check-circle-outline" size="small" color="success" aria-label="Pronúncia ok" />
      </template>
    </v-tooltip>
    <v-alert v-else-if="estado === 'revisar'" type="warning" variant="tonal" density="compact">
      <div class="font-weight-medium">
        Pronúncia a revisar<span v-if="semelhanca"> · {{ semelhanca }}</span>
      </div>
      <div v-if="trecho" class="text-body-2">{{ trecho }}</div>
    </v-alert>
    <span v-else class="text-caption text-medium-emphasis">Pronúncia não verificada</span>
  </div>
</template>
