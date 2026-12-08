<script setup lang="ts">
// Tarefa 4.2 · Campo bilíngue: PT e EN lado a lado, com botões de tradução nos dois sentidos.
import { computed } from 'vue'

const props = defineProps<{
  rotulo: string
  pt: string | null
  en: string | null
  pt_salvo: string | null
  en_salvo: string | null
  desatualizada: boolean
  traduzindo: boolean
  max: number
  data_testid_base: string
}>()

const emit = defineEmits<{
  'update:pt': [valor: string]
  'update:en': [valor: string]
  traduzir: [direcao: 'pt_en' | 'en_pt']
}>()

const norm = (v: string | null | undefined) => v ?? ''

const nao_salvo = computed(() => norm(props.pt) !== norm(props.pt_salvo) || norm(props.en) !== norm(props.en_salvo))
const pt_en_off = computed(() => props.traduzindo || nao_salvo.value || norm(props.pt).trim() === '')
const en_pt_off = computed(() => props.traduzindo || nao_salvo.value || norm(props.en).trim() === '')
</script>

<template>
  <div>
    <v-row dense>
      <v-col cols="12" md="6">
        <v-textarea
          :model-value="norm(pt)"
          :label="`${rotulo} · Português`"
          :counter="max"
          :maxlength="max"
          rows="3"
          auto-grow
          variant="outlined"
          :data-testid="`${data_testid_base}-pt`"
          @update:model-value="emit('update:pt', $event)"
        />
      </v-col>
      <v-col cols="12" md="6">
        <v-textarea
          :model-value="norm(en)"
          :label="`${rotulo} · Inglês (vai para a IA)`"
          :counter="max"
          :maxlength="max"
          rows="3"
          auto-grow
          variant="outlined"
          :data-testid="`${data_testid_base}-en`"
          @update:model-value="emit('update:en', $event)"
        />
      </v-col>
    </v-row>
    <div class="d-flex flex-wrap align-center ga-2 mt-n2 mb-5">
      <v-btn
        size="small"
        variant="tonal"
        :loading="traduzindo"
        :disabled="pt_en_off"
        :data-testid="`${data_testid_base}-pt-en`"
        @click="emit('traduzir', 'pt_en')"
      >
        Traduzir →
      </v-btn>
      <v-btn
        size="small"
        variant="tonal"
        :loading="traduzindo"
        :disabled="en_pt_off"
        :data-testid="`${data_testid_base}-en-pt`"
        @click="emit('traduzir', 'en_pt')"
      >
        ← Traduzir
      </v-btn>
      <span v-if="traduzindo" class="text-caption" :data-testid="`${data_testid_base}-traduzindo`">Traduzindo…</span>
      <v-chip
        v-else-if="desatualizada"
        size="small"
        color="warning"
        variant="tonal"
        :data-testid="`${data_testid_base}-desatualizada`"
      >
        Tradução desatualizada
      </v-chip>
      <span v-if="nao_salvo && !traduzindo" class="text-caption text-medium-emphasis">Salve para traduzir</span>
    </div>
  </div>
</template>
