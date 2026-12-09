<script setup lang="ts">
// Card de episódio no kanban (apresentação): título, páginas, cenas · duração, progresso do passo atual,
// selos de "Gerando" e "Erro". O card inteiro é clicável e emite `abrir`.
import { computed } from 'vue'
import { mdiAlertOutline } from '@mdi/js'
import type { EpisodioApi } from '../../api'
import type { ColunaKanban } from '../../telas/projeto/kanban'

const props = defineProps<{
  episodio: EpisodioApi
  coluna: ColunaKanban
  progresso: { voz_prontas: number; voz_total: number; imagens_prontas: number; total: number }
  vozes_e_videos?: { video_prontos: number; total: number }
  gerando: boolean
  erro: string | null
  destaque: boolean
  duracao_s: number
}>()
const emit = defineEmits<{ abrir: [] }>()

const paginas = computed(() => {
  const p = props.episodio.paginas
  if (!p) return null
  return p.includes('–') ? `Páginas ${p}` : `Página ${p}`
})

const duracao = computed(() => {
  const s = Math.max(0, Math.round(props.duracao_s))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})

const passo = computed(() => {
  if (props.coluna === 'midia') {
    const p = props.progresso
    return `voz ${p.voz_prontas}/${p.voz_total} · imagem ${p.imagens_prontas}/${p.total}`
  }
  if (props.coluna === 'video') {
    const v = props.vozes_e_videos
    return v ? `vídeo ${v.video_prontos}/${v.total}` : null
  }
  if (props.coluna === 'final') {
    return props.episodio.final.existe ? 'vídeo final desatualizado' : 'vídeo final pendente'
  }
  return null
})
</script>

<template>
  <v-card
    flat
    border
    class="card-ep rounded-lg pa-3"
    :class="{ 'card-ep--destaque': destaque }"
    role="button"
    tabindex="0"
    :data-testid="`card-episodio-${episodio.numero}`"
    @click="emit('abrir')"
    @keydown.enter="emit('abrir')"
  >
    <div class="text-body-2 font-weight-medium">{{ episodio.numero }} · {{ episodio.titulo }}</div>
    <div v-if="paginas" class="text-caption text-medium-emphasis">{{ paginas }}</div>
    <div class="text-caption text-medium-emphasis">{{ episodio.cenas }} cenas · {{ duracao }}</div>
    <div v-if="passo" class="text-caption mt-1">{{ passo }}</div>
    <div
      v-if="(episodio.termos_sem_fonte ?? 0) > 0"
      class="d-flex align-center ga-1 text-caption text-warning mt-1"
      data-testid="aviso-termos-sem-fonte"
    >
      <v-icon :icon="mdiAlertOutline" size="14" />
      {{ episodio.termos_sem_fonte }} termo(s) sem fonte no documento
    </div>
    <div v-if="gerando || erro" class="d-flex flex-wrap ga-1 mt-1">
      <v-chip v-if="gerando" size="x-small" color="primary" label>Gerando</v-chip>
      <v-chip v-if="erro" size="x-small" color="error" label>Erro</v-chip>
    </div>
    <div v-if="erro" class="text-caption text-error mt-1">{{ erro }}</div>
  </v-card>
</template>

<style scoped>
.card-ep {
  cursor: pointer;
}
.card-ep--destaque {
  border-color: rgb(var(--v-theme-primary)) !important;
  border-width: 2px;
}
</style>
