<!-- Seção "ComfyUI: modelos e estilos" da tela Sistema (imagem-real-por-cena · D12): lista o catálogo de pesos
     (GET /api/modelos/catalogo) com nome, tamanho, estado e "Instalar". O progresso do
     download vem do evento SSE `modelo_progresso`, guardado em `fila.progresso_modelos`. -->
<template>
  <section data-testid="secao-modelos">
    <h2 class="text-h6 font-weight-semibold mb-2">ComfyUI: modelos e estilos</h2>
    <p class="text-body-2 text-medium-emphasis mb-4">
      Arquivos que o ComfyUI usa para gerar as imagens e os vídeos das cenas. O download é grande e pode levar um tempo.
    </p>

    <v-card variant="outlined" class="pa-4" data-testid="cartao-comfyui-modelos">

    <v-alert v-if="erro_catalogo" type="error" density="compact" class="mb-4" data-testid="modelos-erro-catalogo">
      {{ erro_catalogo }}
    </v-alert>

    <div v-for="grupo in grupos" :key="grupo.chave" :data-testid="`grupo-${grupo.chave}`" class="mb-4">
    <h3 class="text-subtitle-1 font-weight-semibold mb-1">{{ grupo.titulo }}</h3>
    <p class="text-body-2 text-medium-emphasis mb-3" :data-testid="`explicacao-${grupo.chave}`">{{ grupo.explicacao }}</p>
    <v-card
      v-for="modelo in grupo.itens"
      :key="modelo.id"
      variant="outlined"
      class="pa-4 mb-3"
      :data-testid="`modelo-${modelo.id}`"
    >
      <div class="d-flex flex-wrap align-center ga-2">
        <span class="text-subtitle-1">{{ modelo.nome }}</span>
        <span class="text-caption text-medium-emphasis">{{ tamanho_legivel(modelo.tamanho_bytes) }}</span>
        <ChipStatus :status="estado_de(modelo)" />
        <v-spacer />
        <v-btn
          v-if="estado_de(modelo) === 'ausente'"
          size="small"
          variant="tonal"
          :loading="pedindo === modelo.id"
          data-testid="modelo-instalar"
          @click="instalar(modelo)"
        >
          Instalar
        </v-btn>
      </div>

      <div v-if="modelo.descricao" class="text-body-2 text-medium-emphasis mt-1">{{ modelo.descricao }}</div>
      <div v-if="modelo.licenca" class="text-caption text-medium-emphasis">Licença: {{ modelo.licenca }}</div>
      <div v-if="modelo.tipo === 'lora' && modelo.gatilho" class="text-caption text-medium-emphasis">
        Palavra-gatilho: {{ modelo.gatilho }}
      </div>

      <div v-if="estado_de(modelo) === 'baixando'" class="mt-3" data-testid="modelo-progresso">
        <v-progress-linear color="secondary" height="6" rounded :model-value="percentual(modelo)" />
        <div class="text-caption mt-1">
          <span data-testid="modelo-percentual">{{ percentual(modelo) }}%</span>
          · {{ fase_texto(modelo) }}
          <template v-if="progresso(modelo)?.total">
            · {{ tamanho_legivel(progresso(modelo)?.bytes ?? 0) }} de {{ tamanho_legivel(progresso(modelo)?.total ?? 0) }}
          </template>
        </div>
      </div>

      <v-alert
        v-if="mensagem_erro(modelo)"
        type="error"
        density="compact"
        class="mt-3"
        data-testid="modelo-erro"
      >
        {{ mensagem_erro(modelo) }}
        <div v-if="progresso(modelo)?.sugestao" class="text-caption">{{ progresso(modelo)?.sugestao }}</div>
      </v-alert>
    </v-card>
    </div>

    <!-- movimento-real-comfyui · 2.4 · Pacotes de pesos para o vídeo com movimento real. -->
    <h3 class="text-subtitle-1 font-weight-semibold mb-1">Pesos de movimento</h3>
    <p class="text-body-2 text-medium-emphasis mb-3" data-testid="explicacao-movimento">
      Transformam a imagem da cena em vídeo com movimento real; cada pacote é instalado de uma vez.
    </p>
    <PacoteMovimento v-for="id in IDS_PACOTES" :key="id" :pacote_id="id">
      <template v-if="id === 'ltx'" #default>
        <SeletorResolucaoLtx :carregar="obter_resolucao_ltx" :gravar="definir_resolucao_ltx" />
      </template>
    </PacoteMovimento>
    </v-card>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Modelo, ModeloProgresso } from '@compartilhado/contratos'
import { definir_resolucao_ltx, instalar_modelo, listar_modelos, obter_resolucao_ltx } from '../api'
import { useFilaStore } from '../stores/fila'
import ChipStatus from './base/chip_status.vue'
import PacoteMovimento from './pacote_movimento.vue'
import SeletorResolucaoLtx from './seletor_resolucao_ltx.vue'

const fila = useFilaStore()
const modelos = ref<Modelo[]>([])
const IDS_PACOTES = ['ltx', 'wan']
// Dois grupos, nesta ordem; grupo vazio não aparece. Os arquivos de pacote (vídeo) ficam fora daqui:
// são instalados juntos pela seção "Pesos de movimento" (`PacoteMovimento`), logo abaixo.
const grupos = computed(() =>
  [
    {
      chave: 'imagem',
      titulo: 'Checkpoints de imagem',
      explicacao: 'O checkpoint é o modelo principal: define o visual base da imagem (realista, ilustrado, anime).',
      itens: modelos.value.filter((m) => m.tipo === 'checkpoint' && !m.pacote),
    },
    {
      chave: 'estilos',
      titulo: 'Estilos (LoRA)',
      explicacao: 'O estilo é um ajuste leve aplicado por cima do checkpoint; a palavra-gatilho o ativa no pedido da imagem.',
      itens: modelos.value.filter((m) => m.tipo === 'lora'),
    },
  ].filter((g) => g.itens.length > 0),
)
const erro_catalogo = ref<string | null>(null)
const pedindo = ref<string | null>(null)
// Erro ao pedir a instalação (antes de existir evento SSE), por id.
const erros_pedido = ref<Record<string, string>>({})

function progresso(modelo: Modelo): ModeloProgresso | undefined {
  return fila.progresso_modelos[modelo.id]
}

// O último evento SSE manda; sem evento, vale o estado do catálogo.
function estado_de(modelo: Modelo): 'instalado' | 'ausente' | 'baixando' {
  const fase = progresso(modelo)?.fase
  if (fase === 'baixando' || fase === 'verificando') return 'baixando'
  if (fase === 'concluido') return 'instalado'
  if (fase === 'erro') return 'ausente'
  return modelo.estado
}

function percentual(modelo: Modelo): number {
  const p = progresso(modelo)
  if (!p?.total) return 0
  return Math.max(0, Math.min(100, Math.round(((p.bytes ?? 0) / p.total) * 100)))
}

function fase_texto(modelo: Modelo): string {
  return progresso(modelo)?.fase === 'verificando' ? 'Verificando o arquivo' : 'Baixando'
}

function mensagem_erro(modelo: Modelo): string | null {
  const p = progresso(modelo)
  if (p?.fase === 'erro') return p.erro ?? 'Não foi possível instalar o modelo.'
  return erros_pedido.value[modelo.id] ?? null
}

function tamanho_legivel(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

async function instalar(modelo: Modelo): Promise<void> {
  pedindo.value = modelo.id
  delete erros_pedido.value[modelo.id]
  delete fila.progresso_modelos[modelo.id]
  try {
    const resposta = await instalar_modelo(modelo.id)
    modelo.estado = resposta.estado
  } catch (e) {
    erros_pedido.value[modelo.id] = e instanceof Error ? e.message : 'Não foi possível instalar o modelo.'
  } finally {
    pedindo.value = null
  }
}

onMounted(async () => {
  try {
    modelos.value = await listar_modelos()
  } catch {
    erro_catalogo.value = 'Não foi possível carregar o catálogo de modelos.'
  }
})
</script>
