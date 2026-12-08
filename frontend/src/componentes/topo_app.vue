<script setup lang="ts">
// Topo (48 px): breadcrumb montado de `route.meta.migalha` e chip de GPU com a VRAM em uso.
import { mdiChip } from '@mdi/js'
import { computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useProjetoAtualStore } from '../stores/projeto_atual'
import { useRecursosStore } from '../stores/recursos'

// O primeiro nvidia-smi é lento: se o perfil continuar nulo, tenta mais uma vez após este tempo.
const ESPERA_NOVA_TENTATIVA_MS = 3000

const route = useRoute()
const recursos = useRecursosStore()
const projeto_atual = useProjetoAtualStore()

const migalhas = computed(() => {
  const meta = route.meta.migalha
  let textos = Array.isArray(meta) ? meta : meta ? [meta] : []
  // Rotas de projeto: "Projetos › <título do projeto_atual> › <etapa>".
  if (route.matched.some((r) => r.meta.projeto)) {
    const titulo =
      projeto_atual.projeto?.id === route.params.id ? projeto_atual.projeto.titulo : 'Projeto'
    textos = ['Projetos', titulo, ...(meta && meta !== 'Projetos' ? [String(meta)] : [])]
  }
  return textos.map((title) => ({ title, disabled: true }))
})

// 9,5 em vez de 9.5; inteiros sem casa decimal.
function formatar_gb(valor: number): string {
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(1).replace('.', ',')
}

const texto_gpu = computed(() => {
  const gpu = recursos.gpus[0]
  if (!gpu) return null
  const usada = gpu.vram_total_gb - gpu.vram_livre_gb
  return { nome: gpu.nome, vram: `${formatar_gb(usada)}/${formatar_gb(gpu.vram_total_gb)} GB` }
})

let temporizador: ReturnType<typeof setTimeout> | null = null

onMounted(async () => {
  await recursos.carregar()
  if (recursos.perfil) return
  temporizador = setTimeout(() => {
    temporizador = null
    void recursos.carregar()
  }, ESPERA_NOVA_TENTATIVA_MS)
})

onUnmounted(() => {
  if (temporizador !== null) clearTimeout(temporizador)
  temporizador = null
})
</script>

<template>
  <v-app-bar :height="48" flat color="surface" border data-testid="topo">
    <v-breadcrumbs :items="migalhas" class="px-4" data-testid="migalhas">
      <template #divider>
        <span aria-hidden="true">›</span>
      </template>
    </v-breadcrumbs>
    <v-spacer />
    <v-chip
      class="mr-4"
      variant="tonal"
      :prepend-icon="mdiChip"
      :color="texto_gpu ? 'secondary' : 'grey'"
      data-testid="chip-gpu"
    >
      <template v-if="texto_gpu">{{ texto_gpu.nome }} · {{ texto_gpu.vram }}</template>
      <template v-else>GPU indisponível</template>
    </v-chip>
  </v-app-bar>
</template>
