<script setup lang="ts">
// Campos técnicos da aba Configurações (dentro de "Avançado"): modelo do Ollama, estilo, checkpoint,
// modo de vídeo e, com LTX ou Wan, o estado dos pesos. Mudar estilo, checkpoint ou modo de vídeo
// avisa a aba (`personalizar`), que passa o visual para "personalizado".
import { computed } from 'vue'
import type { Modelo } from '../../api'
import { campos_do_modo, ITENS_MODO, valor_do_modo } from '../../modo_video'
import PacoteMovimento from '../pacote_movimento.vue'
import SelecaoImagem from './selecao_imagem.vue'

defineProps<{
  itens_modelo: Array<{ title: string; value: string }>
  loras: string[]
  catalogo: Modelo[]
}>()
const emit = defineEmits<{ personalizar: [] }>()

const modelo = defineModel<string>('modelo', { required: true })
const estilo = defineModel<string | null>('estilo', { required: true })
const checkpoint = defineModel<string | null>('checkpoint', { required: true })
const modo_video = defineModel<string>('modo_video', { required: true })
const modelo_movimento = defineModel<string>('modelo_movimento', { required: true })
const fallback = defineModel<boolean>('fallback', { required: true })

const modo_atual = computed(() => valor_do_modo(modo_video.value, modelo_movimento.value))
const em_movimento = computed(() => modo_atual.value !== 'ken_burns')

function escolher_modo(valor: string | null): void {
  const campos = valor ? campos_do_modo(valor) : null
  if (!campos) return
  modo_video.value = campos.modo_video
  if (campos.modelo_movimento) modelo_movimento.value = campos.modelo_movimento
  emit('personalizar')
}
function escolher_estilo(v: string | null): void {
  estilo.value = v
  emit('personalizar')
}
function escolher_checkpoint(v: string | null): void {
  checkpoint.value = v
  emit('personalizar')
}
</script>

<template>
  <div class="d-flex flex-column ga-4" data-testid="avancado-configuracoes">
    <v-select
      v-model="modelo"
      :items="itens_modelo"
      label="Modelo do Ollama"
      variant="outlined"
      density="comfortable"
      hide-details
      data-testid="select-modelo"
    />
    <selecao-imagem
      :estilo="estilo"
      :checkpoint="checkpoint"
      :loras="loras"
      :catalogo="catalogo"
      @update:estilo="escolher_estilo"
      @update:checkpoint="escolher_checkpoint"
    />
    <v-select
      :model-value="modo_atual"
      :items="ITENS_MODO"
      item-value="valor"
      item-title="titulo"
      label="Modo de vídeo"
      variant="outlined"
      density="comfortable"
      hide-details
      data-testid="select-modo-video"
      @update:model-value="escolher_modo"
    />
    <div v-if="em_movimento" data-testid="opcoes-movimento">
      <pacote-movimento :key="modo_atual" :pacote_id="modo_atual" />
      <v-switch
        v-model="fallback"
        label="Usar Ken Burns se faltar memória de vídeo"
        color="primary"
        density="compact"
        hide-details
        data-testid="switch-fallback-ken-burns"
      />
    </div>
  </div>
</template>
