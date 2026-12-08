<script setup lang="ts">
// Card de projeto na grade: miniatura (1ª imagem de cena, ou placeholder), título, descrição curta,
// modelo, data de atualização e a barra de etapas. O card inteiro leva ao projeto.
import { mdiMovieOpenOutline } from '@mdi/js'
import { computed, ref } from 'vue'
import type { Etapa } from '@compartilhado/contratos'
import { url_midia, type Projeto } from '../../api'
import BarraEtapas from '../base/barra_etapas.vue'

const props = defineProps<{ projeto: Projeto; etapas?: Etapa[] }>()

// Sem imagem no disco (404) a <img> falha e o placeholder assume.
const sem_miniatura = ref(false)
const miniatura = computed(() => url_midia(props.projeto.id, 'cena_1/imagem.png', props.projeto.atualizado_em))
const data = computed(() => new Date(props.projeto.atualizado_em).toLocaleDateString('pt-BR'))
</script>

<template>
  <v-card
    flat
    border
    class="rounded-lg card-projeto"
    :to="`/projetos/${projeto.id}`"
    :aria-label="`Abrir o projeto ${projeto.titulo}`"
    data-testid="card-projeto"
    :data-titulo="projeto.titulo"
  >
    <div class="card-projeto__midia d-flex align-center justify-center bg-surface-variant">
      <img
        v-if="!sem_miniatura"
        :src="miniatura"
        alt=""
        class="card-projeto__img"
        data-testid="card-projeto-miniatura"
        @error="sem_miniatura = true"
      />
      <v-icon v-else :icon="mdiMovieOpenOutline" size="40" class="text-medium-emphasis" data-testid="card-projeto-placeholder" />
    </div>
    <v-card-text class="pb-2">
      <h2 class="text-subtitle-1 font-weight-semibold card-projeto__titulo" :title="projeto.titulo">{{ projeto.titulo }}</h2>
      <p class="text-body-2 text-medium-emphasis card-projeto__descricao mt-1">
        {{ projeto.descricao || 'Sem descrição' }}
      </p>
      <div class="d-flex align-center ga-2 mt-3 text-caption text-medium-emphasis">
        <v-chip size="x-small" variant="outlined" data-testid="chip-modelo">{{ projeto.modelo }}</v-chip>
        <span>{{ data }}</span>
      </div>
    </v-card-text>
    <v-card-actions class="px-4 pb-3 pt-0">
      <barra-etapas :etapas="etapas" />
    </v-card-actions>
  </v-card>
</template>

<style scoped>
.card-projeto__midia {
  aspect-ratio: 16 / 9;
  overflow: hidden;
}
.card-projeto__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.card-projeto__titulo,
.card-projeto__descricao {
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
}
.card-projeto__titulo {
  -webkit-line-clamp: 1;
  line-clamp: 1;
}
.card-projeto__descricao {
  -webkit-line-clamp: 2;
  line-clamp: 2;
  min-height: 2.6em;
}
</style>
