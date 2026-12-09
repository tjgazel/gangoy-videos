<!-- Seletor da resolução do vídeo com movimento (LTX) na tela Sistema.
     Fica no cartão do LTX-Video. Lê GET /api/recursos/resolucao-ltx e grava com PUT; a leitura e a gravação chegam por props
     (o cliente único api.ts é quem fala com a API). -->
<template>
  <section data-testid="seletor-resolucao-ltx">
    <h3 class="text-subtitle-2 font-weight-semibold mb-1">Resolução do vídeo</h3>
    <p class="text-body-2 text-medium-emphasis mb-2">Vale para os próximos vídeos gerados com LTX.</p>

    <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-2" data-testid="resolucao-erro">
      {{ erro }}
    </v-alert>

    <v-radio-group :model-value="atual" :disabled="salvando" hide-details @update:model-value="trocar">
      <v-radio v-for="o in opcoes" :key="o" :value="o" :label="rotulo(o)" />
    </v-radio-group>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

export interface EstadoResolucaoLtx { resolucao_ltx: string; opcoes: string[] }

const props = defineProps<{
  carregar: () => Promise<EstadoResolucaoLtx>
  gravar: (valor: string) => Promise<EstadoResolucaoLtx>
}>()

const ROTULOS: Record<string, string> = {
  '832x480': '832x480 (leve)',
  '960x544': '960x544 (padrão)',
  '1216x704': '1216x704 (melhor; exige mais VRAM)',
}

const opcoes = ref<string[]>([])
const atual = ref('')
const salvando = ref(false)
const erro = ref('')

function rotulo(o: string): string {
  return ROTULOS[o] ?? o
}

async function carregar_estado(): Promise<void> {
  try {
    const dados = await props.carregar()
    opcoes.value = dados.opcoes
    atual.value = dados.resolucao_ltx
  } catch {
    erro.value = 'Não foi possível ler a resolução. Confira se o app está aberto.'
  }
}

async function trocar(valor: string | null): Promise<void> {
  if (valor === null || valor === atual.value) return
  salvando.value = true
  erro.value = ''
  try {
    const dados = await props.gravar(valor)
    atual.value = dados.resolucao_ltx
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Falha ao salvar a resolução.'
  } finally {
    salvando.value = false
  }
}

onMounted(carregar_estado)
</script>
