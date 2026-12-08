<script setup lang="ts">
// Cabeçalho padrão das telas: título (h1), subtítulo opcional e ações à direita.
defineProps<{ titulo: string; subtitulo?: string }>()
</script>

<template>
  <header class="d-flex align-center flex-wrap ga-4 mb-6" data-testid="cabecalho-pagina">
    <div class="flex-grow-1">
      <h1 class="text-h5 font-weight-semibold">{{ titulo }}</h1>
      <p v-if="subtitulo" class="text-body-2 text-medium-emphasis mt-1">{{ subtitulo }}</p>
    </div>
    <div class="d-flex align-center ga-2">
      <slot name="acoes" />
    </div>
  </header>
</template>
