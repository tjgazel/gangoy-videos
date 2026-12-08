<script setup lang="ts">
// Timeline horizontal da etapa Montagem (voz-e-montagem-na-tela · D13): um bloco por cena, em ordem,
// com miniatura, duração e indicador de áudio. Cena sem clipe aparece marcada como faltante.
// Só apresenta: os dados vêm de GET /api/projetos/:id/montagem.
import { mdiAlertCircleOutline, mdiVolumeHigh, mdiVolumeOff } from '@mdi/js'
import { computed } from 'vue'
import { url_api_midia, type EstadoMontagem } from '../../api'

type Cena = EstadoMontagem['cenas'][number]

const props = defineProps<{ cenas: EstadoMontagem['cenas']; episodios?: EstadoMontagem['episodios'] }>()

// Com mais de um episódio, as cenas (já em ordem) são fatiadas pela contagem `cenas` de cada episódio;
// com um só (ou nenhum), um grupo único sem cabeçalho, igual à lista plana de antes.
const com_cabecalho = computed(() => (props.episodios?.length ?? 0) > 1)
const grupos = computed(() => {
  if (!com_cabecalho.value) return [{ numero: 0, titulo: '', cenas: props.cenas as Cena[] }]
  let inicio = 0
  const lista = [...(props.episodios ?? [])].sort((a, b) => a.numero - b.numero).map((e) => {
    const cenas = props.cenas.slice(inicio, inicio + e.cenas)
    inicio += e.cenas
    return { numero: e.numero, titulo: e.titulo, cenas }
  })
  // Cenas além da soma dos episódios ficam no último grupo, para nada sumir da timeline.
  if (inicio < props.cenas.length) lista[lista.length - 1].cenas.push(...props.cenas.slice(inicio))
  return lista
})

function duracao_legivel(s: number | null): string {
  return s === null ? '—' : `${s.toFixed(1).replace('.', ',')} s`
}
</script>

<template>
  <div class="timeline" data-testid="montagem-timeline" role="list">
    <div
      v-for="g in grupos"
      :key="g.numero"
      :class="com_cabecalho ? 'grupo' : 'grupo--plano'"
      :data-testid="com_cabecalho ? 'grupo-timeline' : undefined"
    >
      <h3 v-if="com_cabecalho" class="text-subtitle-2 font-weight-medium mb-2" data-testid="cabecalho-timeline">
        Episódio {{ g.numero }}<template v-if="g.titulo"> · {{ g.titulo }}</template>
      </h3>
      <div class="grupo__clipes">
    <div
      v-for="c in g.cenas"
      :key="c.ordem"
      :class="['clipe', { 'clipe--faltante': !c.video }]"
      role="listitem"
      :data-testid="`clipe-${c.ordem}`"
    >
      <div class="clipe__miniatura">
        <img v-if="c.miniatura" :src="url_api_midia(c.miniatura)" :alt="`Miniatura da cena ${c.ordem}`" />
        <div v-if="!c.video" class="clipe__faltante text-error" data-testid="clipe-faltante">
          <v-icon :icon="mdiAlertCircleOutline" size="18" />
          <span class="text-caption">Sem clipe</span>
        </div>
      </div>
      <div class="d-flex align-center ga-1 mt-1">
        <span class="text-body-2 font-weight-medium">Cena {{ c.ordem }}</span>
        <v-spacer />
        <v-icon
          v-if="c.audio_exigido && c.audio"
          :icon="mdiVolumeHigh"
          size="16"
          color="success"
          :aria-label="`Cena ${c.ordem} com áudio`"
          role="img"
          data-testid="audio-ok"
        />
        <v-icon
          v-else-if="c.audio_exigido"
          :icon="mdiVolumeOff"
          size="16"
          color="warning"
          :aria-label="`Cena ${c.ordem} sem áudio`"
          role="img"
          data-testid="audio-ausente"
        />
      </div>
      <span class="text-caption text-medium-emphasis">{{ duracao_legivel(c.duracao_s) }}</span>
    </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 8px;
}
.grupo {
  display: flex;
  flex-direction: column;
}
.grupo__clipes {
  display: flex;
  gap: 12px;
}
.grupo--plano {
  display: contents;
}
.grupo--plano > .grupo__clipes {
  display: contents;
}
.clipe {
  flex: 0 0 140px;
  display: flex;
  flex-direction: column;
}
.clipe__miniatura {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 6px;
  overflow: hidden;
  background: rgba(var(--v-theme-on-surface), 0.08);
}
.clipe__miniatura img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.clipe--faltante .clipe__miniatura {
  border: 1px dashed rgb(var(--v-theme-error));
}
.clipe__faltante {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
</style>
