<script setup lang="ts">
// Prévia de mídia (imagem-real-por-cena · D10): mostra imagem, vídeo ou áudio da rota de mídia
// conforme a extensão. Sem caminho → placeholder; falha ao carregar → texto em pt-BR. A versão
// (`atualizado_em`) entra na URL, então um arquivo re-gerado aparece sem recarregar a página.
import { computed, ref, watch } from 'vue'
import { mdiImageOutline } from '@mdi/js'
import { url_midia } from '../../api'

const props = defineProps<{
  projeto_id: string
  caminho: string | null
  atualizado_em?: number | string | null
}>()

const falhou = ref(false)

const tipo = computed<'imagem' | 'video' | 'audio' | null>(() => {
  const ext = props.caminho?.split('.').pop()?.toLowerCase() ?? ''
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'imagem'
  if (ext === 'mp4') return 'video'
  if (['wav', 'mp3'].includes(ext)) return 'audio'
  return null
})

const src = computed(() =>
  props.caminho ? url_midia(props.projeto_id, props.caminho, props.atualizado_em) : '',
)

// Um arquivo novo ganha nova chance de carregar.
watch(src, () => {
  falhou.value = false
})
</script>

<template>
  <div class="previa-midia" data-testid="previa-midia">
    <p v-if="falhou" class="text-body-2 text-error" data-testid="previa-erro">
      Não foi possível carregar a mídia
    </p>
    <template v-else-if="tipo === 'imagem'">
      <img :src="src" alt="Prévia da imagem da cena" class="previa-midia__img" @error="falhou = true" />
    </template>
    <video v-else-if="tipo === 'video'" :src="src" controls class="previa-midia__img" @error="falhou = true" />
    <audio v-else-if="tipo === 'audio'" :src="src" controls preload="none" @error="falhou = true" />
    <div v-else class="text-center text-medium-emphasis py-6" data-testid="previa-placeholder">
      <v-icon :icon="mdiImageOutline" size="32" />
      <p class="text-body-2 mt-1">Sem mídia ainda</p>
    </div>
  </div>
</template>

<style scoped>
.previa-midia__img {
  display: block;
  max-width: 100%;
  height: auto;
}
</style>
