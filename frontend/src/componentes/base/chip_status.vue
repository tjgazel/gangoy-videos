<script setup lang="ts">
// Chip de status: sempre texto + ícone + cor (status desconhecido: o próprio valor, cor neutra).
import { mdiHelpCircleOutline } from '@mdi/js'
import { computed } from 'vue'
import { STATUS_UI } from '../../rotulos'

const props = defineProps<{ status: string }>()

const ui = computed(
  () => STATUS_UI[props.status] ?? { texto: props.status, cor: 'grey', icone: mdiHelpCircleOutline },
)
</script>

<template>
  <v-chip :color="ui.cor" :prepend-icon="ui.icone" size="small" variant="tonal" data-testid="chip-status">
    {{ ui.texto }}
  </v-chip>
</template>
