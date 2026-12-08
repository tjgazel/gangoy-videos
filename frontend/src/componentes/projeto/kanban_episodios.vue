<script setup lang="ts">
// Kanban de episódios: 6 colunas pela situação de cada episódio (coluna_do_episodio).
// O Planejado mostra só os 5 primeiros, com um "+N" que expande.
import { computed, ref } from 'vue'
import type { Cena, EpisodioApi, EstadoRender, EstadoVoz } from '../../api'
import { COLUNAS_KANBAN, coluna_do_episodio, progresso_midia, type ColunaKanban } from '../../telas/projeto/kanban'
import CardEpisodioKanban from './card_episodio_kanban.vue'

const LIMITE_PLANEJADO = 5

const props = defineProps<{
  episodios: EpisodioApi[]
  cenas: Cena[]
  estado_render: EstadoRender | null
  estado_voz: EstadoVoz | null
  jobs_ativos: number[]
  erros: Record<number, string>
  proximo: number | null
}>()
const emit = defineEmits<{ abrir: [numero: number] }>()

const expandido = ref(false)

const itens = computed(() =>
  props.episodios.map((ep) => {
    const cenas_do_ep = props.cenas.filter((c) => c.episodio === ep.numero)
    const ativo = props.jobs_ativos.includes(ep.numero)
    const coluna = coluna_do_episodio(ep, cenas_do_ep, props.estado_render, props.estado_voz, ativo)
    const videos = cenas_do_ep.filter((c) => props.estado_render?.cenas.find((r) => r.ordem === c.ordem)?.video).length
    return {
      ep,
      coluna,
      ativo,
      progresso: progresso_midia(cenas_do_ep, props.estado_render, props.estado_voz),
      videos: { video_prontos: videos, total: cenas_do_ep.length },
      duracao_s: cenas_do_ep.reduce((s, c) => s + (c.duracao_s ?? 0), 0) || ep.duracao_s,
      n_cenas: cenas_do_ep.length,
    }
  }),
)

function da_coluna(id: ColunaKanban) {
  return itens.value.filter((i) => i.coluna === id)
}
function visiveis(id: ColunaKanban) {
  const todos = da_coluna(id)
  return id === 'planejado' && !expandido.value ? todos.slice(0, LIMITE_PLANEJADO) : todos
}
</script>

<template>
  <div class="kanban" data-testid="kanban-episodios">
    <section
      v-for="col in COLUNAS_KANBAN"
      :key="col.id"
      class="kanban__coluna"
      :data-testid="`coluna-${col.id}`"
    >
      <header class="text-subtitle-2 mb-2">
        {{ col.titulo }} <span class="text-medium-emphasis">{{ da_coluna(col.id).length }}</span>
      </header>
      <div class="d-flex flex-column ga-2">
        <CardEpisodioKanban
          v-for="i in visiveis(col.id)"
          :key="i.ep.numero"
          :episodio="i.n_cenas ? { ...i.ep, cenas: i.n_cenas } : i.ep"
          :coluna="i.coluna"
          :progresso="i.progresso"
          :vozes_e_videos="i.videos"
          :gerando="i.ativo"
          :erro="erros[i.ep.numero] ?? null"
          :destaque="proximo === i.ep.numero"
          :duracao_s="i.duracao_s"
          @abrir="emit('abrir', i.ep.numero)"
        />
        <v-btn
          v-if="col.id === 'planejado' && da_coluna('planejado').length > LIMITE_PLANEJADO && !expandido"
          variant="text"
          size="small"
          data-testid="planejado-mais"
          @click="expandido = true"
        >
          +{{ da_coluna('planejado').length - LIMITE_PLANEJADO }}
        </v-btn>
      </div>
    </section>
  </div>
</template>

<style scoped>
.kanban {
  display: grid;
  grid-template-columns: repeat(6, minmax(220px, 1fr));
  gap: 12px;
  overflow-x: auto;
}
@media (max-width: 600px) {
  .kanban {
    grid-template-columns: 1fr;
  }
}
</style>
