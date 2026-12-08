<script setup lang="ts">
// Barra compacta com os 6 pontos de etapa do projeto (roteiro → montagem). Cada ponto tem cor,
// ícone e texto acessível do estado. Sem `etapas` (ainda carregando ou falha), pontos neutros.
import { mdiCircleOutline } from '@mdi/js'
import { computed } from 'vue'
import { ORDEM_ETAPAS, type Etapa, type IdEtapa } from '@compartilhado/contratos'
import { STATUS_UI } from '../../rotulos'

const props = defineProps<{ etapas?: Etapa[] }>()

const NOMES: Record<IdEtapa, string> = {
  roteiro: 'Roteiro',
  personagens: 'Personagens',
  cenas: 'Cenas',
  voz: 'Voz',
  render: 'Render',
  montagem: 'Montagem',
}

const pontos = computed(() =>
  ORDEM_ETAPAS.map((id) => {
    const etapa = props.etapas?.find((e) => e.id === id)
    const ui = etapa ? STATUS_UI[etapa.estado] : undefined
    return {
      id,
      cor: ui?.cor ?? 'grey',
      icone: ui?.icone ?? mdiCircleOutline,
      rotulo: `${NOMES[id]}: ${etapa ? (ui?.texto ?? etapa.estado).toLowerCase() : 'sem informação'}`,
      neutro: !etapa,
    }
  }),
)
</script>

<template>
  <div class="d-flex align-center ga-1" role="group" aria-label="Etapas do projeto" data-testid="barra-etapas">
    <span
      v-for="p in pontos"
      :key="p.id"
      role="img"
      :aria-label="p.rotulo"
      :title="p.rotulo"
      :class="{ 'opacity-40': p.neutro }"
      data-testid="ponto-etapa"
    >
      <v-icon :icon="p.icone" :color="p.cor" size="18" />
    </span>
  </div>
</template>
