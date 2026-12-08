<script setup lang="ts">
// Progresso de um job: rótulo amigável, barra (acento ciano), "%", etapa, status e botão cancelar
// enquanto pendente ou executando (design D-10). Quem cancela é o pai (emite `cancelar`).
import { mdiClose } from '@mdi/js'
import { computed } from 'vue'
import type { JobFila } from '../../stores/fila'
import { rotulo_referencia } from '../../rotulos'
import ChipStatus from './chip_status.vue'

// `compacto`: uma linha só (dock de altura fixa): sem a etapa e com barra fina.
const props = defineProps<{ job: JobFila; compacto?: boolean }>()
defineEmits<{ cancelar: [] }>()

const rotulo = computed(() => rotulo_referencia(props.job.referencia, props.job.nome))
const progresso = computed(() => Math.max(0, Math.min(100, props.job.progresso ?? 0)))
const ativo = computed(() => props.job.status === 'pendente' || props.job.status === 'executando')
// Interrompido por cancelamento do usuário aparece como "Cancelado".
const status_chip = computed(() =>
  props.job.status === 'interrompido' && props.job.cancelado_em ? 'cancelado' : props.job.status,
)
</script>

<template>
  <div :class="['progresso-job', { 'progresso-job--compacto': compacto }]" data-testid="progresso-job">
    <div class="d-flex align-center ga-2">
      <span class="text-body-2 font-weight-medium text-truncate">{{ rotulo }}</span>
      <chip-status :status="status_chip" />
      <v-spacer />
      <span v-if="ativo" class="text-caption" data-testid="progresso-percentual">{{ progresso }}%</span>
      <v-btn
        v-if="ativo"
        :icon="mdiClose"
        size="x-small"
        variant="text"
        :aria-label="`Cancelar ${rotulo}`"
        data-testid="progresso-cancelar"
        @click="$emit('cancelar')"
      />
    </div>
    <v-progress-linear
      v-if="ativo"
      class="mt-1"
      color="secondary"
      :height="compacto ? 3 : 6"
      rounded
      :model-value="progresso"
    />
    <div v-if="job.etapa && ativo && !compacto" class="text-caption text-medium-emphasis mt-1" data-testid="progresso-etapa">
      {{ job.etapa }}
    </div>
  </div>
</template>
