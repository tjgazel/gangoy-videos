<script setup lang="ts">
// Estados padrão de tela: carregando, vazio e erro (com "Tentar de novo").
import { mdiAlertCircle } from '@mdi/js'

defineProps<{
  estado: 'carregando' | 'vazio' | 'erro'
  mensagem?: string
  sugestao?: string
  texto_vazio?: string
}>()

defineEmits<{ tentar: [] }>()
</script>

<template>
  <div class="py-8 text-center" data-testid="estado-tela">
    <v-progress-circular
      v-if="estado === 'carregando'"
      indeterminate
      color="primary"
      aria-label="Carregando"
    />

    <div v-else-if="estado === 'vazio'">
      <p class="text-body-1 text-medium-emphasis mb-4">{{ texto_vazio }}</p>
      <slot name="acao_vazio" />
    </div>

    <div v-else>
      <v-icon :icon="mdiAlertCircle" color="error" size="32" class="mb-2" />
      <p class="text-body-1">{{ mensagem }}</p>
      <p v-if="sugestao" class="text-body-2 text-medium-emphasis mt-1">{{ sugestao }}</p>
      <v-btn color="primary" variant="tonal" class="mt-4" @click="$emit('tentar')">Tentar de novo</v-btn>
    </div>
  </div>
</template>
