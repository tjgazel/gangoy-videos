<!-- vozes-gratis · 4.4 · Seletor da GPU da voz no cartão do VoxCPM2 (tela Sistema, vozes-padrao 4.11) ("Automática" ou uma GPU detectada).
     Lê GET /api/recursos e grava com PUT /api/recursos/gpu-voz. Quando a GPU escolhida é a mesma
     do ComfyUI, avisa que as duas tarefas vão dividir a placa.
     A leitura e a gravação chegam por props (o cliente único api.ts é quem fala com a API). -->
<template>
  <section data-testid="seletor-gpu-voz">
    <div class="text-subtitle-2 mb-1">GPU da voz</div>
    <p class="text-body-2 text-medium-emphasis mb-2">
      Voz local (VoxCPM2) e checagem rodam na GPU escolhida. A troca vale na próxima síntese.
    </p>

    <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-2" data-testid="gpu-voz-erro">
      {{ erro }}
    </v-alert>
    <p v-else-if="gpus.length === 0 && carregado" class="text-body-2 text-medium-emphasis">
      Nenhuma GPU detectada nesta máquina.
    </p>

    <v-radio-group v-else :model-value="atual" :disabled="salvando" hide-details @update:model-value="trocar">
      <v-radio value="auto" label="Automática (recomendada)" />
      <v-radio v-for="(gpu, i) in gpus" :key="i" :value="String(i)" :label="`${i} · ${gpu.nome} (${gpu.vram_total_gb} GB)`" />
    </v-radio-group>

    <v-alert v-if="divide_placa" type="warning" variant="tonal" density="compact" class="mt-2" data-testid="gpu-voz-aviso">
      A voz vai dividir a placa com o ComfyUI; gerar imagem e voz ao mesmo tempo pode faltar memória.
    </v-alert>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

interface GpuItem { nome: string; vram_total_gb: number }
export interface EstadoGpuVoz { gpus: GpuItem[]; gpu_voz: string; gpu_comfyui: string }

const props = defineProps<{
  carregar: () => Promise<EstadoGpuVoz>
  gravar: (gpu: string) => Promise<void>
}>()

const gpus = ref<GpuItem[]>([])
const atual = ref('auto')
const gpu_comfyui = ref('0')
const salvando = ref(false)
const carregado = ref(false)
const erro = ref('')

// Só a GPU escolhida explicitamente conta: a automática evita a "0" quando há outra placa.
const divide_placa = computed(() => atual.value !== 'auto' && atual.value === gpu_comfyui.value)

async function carregar_estado(): Promise<void> {
  try {
    const dados = await props.carregar()
    gpus.value = dados.gpus
    atual.value = dados.gpu_voz
    gpu_comfyui.value = dados.gpu_comfyui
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
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Falha ao salvar a GPU.'
  } finally {
    salvando.value = false
  }
}

onMounted(carregar_estado)
</script>
