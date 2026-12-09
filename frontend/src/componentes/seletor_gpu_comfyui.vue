<!-- movimento-real-comfyui · 3.4 (D13) · Seletor da GPU do ComfyUI no cartão do ComfyUI (tela Sistema, vozes-padrao 4.11).
     Lê GET /api/recursos e grava com PUT /api/recursos/gpu-comfyui. Desabilitado quando a GPU vem
     da variável GANGOY_GPU_COMFYUI; depois de trocar, avisa para reiniciar o ComfyUI.
     A leitura e a gravação chegam por props (o cliente único api.ts é quem fala com a API). -->
<template>
  <section data-testid="seletor-gpu-comfyui">
    <div class="text-subtitle-2 mb-1">GPU do ComfyUI</div>
    <p class="text-body-2 text-medium-emphasis mb-2">
      Imagem e movimento rodam na GPU escolhida. A troca vale na próxima vez que o ComfyUI abrir.
    </p>

    <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-2" data-testid="gpu-erro">
      {{ erro }}
    </v-alert>
    <p v-else-if="gpus.length === 0 && carregado" class="text-body-2 text-medium-emphasis">
      Nenhuma GPU detectada nesta máquina.
    </p>

    <v-radio-group v-else :model-value="atual" :disabled="fixa || salvando" hide-details @update:model-value="trocar">
      <v-radio v-for="(gpu, i) in gpus" :key="i" :value="String(i)" :label="`${i} · ${gpu.nome} (${gpu.vram_total_gb} GB)`" />
    </v-radio-group>

    <p v-if="fixa" class="text-caption text-medium-emphasis mt-2" data-testid="gpu-fixa">
      Definida pela variável de ambiente GANGOY_GPU_COMFYUI; remova-a para escolher aqui.
    </p>
    <v-alert v-if="avisar_reinicio" type="info" variant="tonal" density="compact" class="mt-2" data-testid="gpu-reiniciar">
      Reinicie o ComfyUI para usar a GPU nova.
    </v-alert>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

interface GpuItem { nome: string; vram_total_gb: number }
export interface EstadoGpuComfyui { gpus: GpuItem[]; gpu_comfyui: string; gpu_comfyui_fixa: boolean }

const props = defineProps<{
  carregar: () => Promise<EstadoGpuComfyui>
  gravar: (gpu: string) => Promise<void>
}>()

const gpus = ref<GpuItem[]>([])
const atual = ref('0')
const fixa = ref(false)
const salvando = ref(false)
const carregado = ref(false)
const erro = ref('')
const avisar_reinicio = ref(false)

async function carregar_estado(): Promise<void> {
  try {
    const dados = await props.carregar()
    gpus.value = dados.gpus
    atual.value = dados.gpu_comfyui
    fixa.value = dados.gpu_comfyui_fixa
  } catch {
    erro.value = 'Não foi possível ler as GPUs. Confira se o app está aberto.'
  } finally {
    carregado.value = true
  }
}

async function trocar(gpu: string | null): Promise<void> {
  if (gpu === null || gpu === atual.value) return
  salvando.value = true
  erro.value = ''
  try {
    await props.gravar(gpu)
    atual.value = gpu
    avisar_reinicio.value = true
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Falha ao salvar a GPU.'
  } finally {
    salvando.value = false
  }
}

onMounted(carregar_estado)
</script>
