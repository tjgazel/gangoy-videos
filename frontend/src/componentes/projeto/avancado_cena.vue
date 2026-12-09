<script setup lang="ts">
// Bloco "Avançado" do card de cena: pares Imagem/Movimento PT/EN, duração e geração por tipo de mídia.
import CampoBilingue from './campo_bilingue.vue'

defineProps<{
  ordem: number
  pt_visual_salvo: string | null
  en_visual_salvo: string | null
  pt_mov_salvo: string | null
  en_mov_salvo: string | null
  desatualizada_visual: boolean
  desatualizada_movimento: boolean
  traduzindo_visual: boolean
  traduzindo_movimento: boolean
  opcoes_duracao: number[]
  voz_bloqueada: boolean
  imagem_bloqueada: boolean
  video_bloqueado: boolean
  // voz-exclusiva-personagem · 5.1 · "Falta voz para: ..." no title dos botões de voz e vídeo.
  motivo_sem_voz?: string
}>()
const prompt_pt = defineModel<string>('prompt_pt', { required: true })
const prompt = defineModel<string>('prompt', { required: true })
const movimento_pt = defineModel<string>('movimento_pt', { required: true })
const movimento = defineModel<string>('movimento', { required: true })
const duracao = defineModel<number>('duracao', { required: true })

const emit = defineEmits<{
  traduzir: [campo: 'visual' | 'movimento', direcao: 'pt_en' | 'en_pt']
  gerar: [tipo: 'voz' | 'imagem' | 'video']
}>()
</script>

<template>
  <v-expansion-panels data-testid="avancado" class="mt-2">
    <v-expansion-panel title="Avançado">
      <v-expansion-panel-text>
        <campo-bilingue
          v-model:pt="prompt_pt"
          v-model:en="prompt"
          rotulo="Imagem"
          :pt_salvo="pt_visual_salvo"
          :en_salvo="en_visual_salvo"
          :desatualizada="desatualizada_visual"
          :traduzindo="traduzindo_visual"
          :max="400"
          :data_testid_base="`cena-${ordem}-visual`"
          @traduzir="emit('traduzir', 'visual', $event)"
        />
        <campo-bilingue
          v-model:pt="movimento_pt"
          v-model:en="movimento"
          rotulo="Movimento"
          :pt_salvo="pt_mov_salvo"
          :en_salvo="en_mov_salvo"
          :desatualizada="desatualizada_movimento"
          :traduzindo="traduzindo_movimento"
          :max="200"
          :data_testid_base="`cena-${ordem}-movimento`"
          @traduzir="emit('traduzir', 'movimento', $event)"
        />
        <v-select
          v-model="duracao"
          :items="opcoes_duracao"
          label="Duração"
          suffix="s"
          variant="outlined"
          density="comfortable"
          data-testid="campo-duracao"
        />
        <div class="d-flex flex-wrap ga-2">
          <span :title="motivo_sem_voz">
            <v-btn variant="tonal" :disabled="voz_bloqueada" data-testid="btn-gerar-voz" @click="emit('gerar', 'voz')">
              Gerar voz
            </v-btn>
          </span>
          <v-btn variant="tonal" :disabled="imagem_bloqueada" data-testid="btn-gerar-imagem" @click="emit('gerar', 'imagem')">
            Gerar imagem
          </v-btn>
          <span :title="motivo_sem_voz">
            <v-btn variant="tonal" :disabled="video_bloqueado" data-testid="btn-gerar-video" @click="emit('gerar', 'video')">
              Gerar vídeo
            </v-btn>
          </span>
        </div>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>
