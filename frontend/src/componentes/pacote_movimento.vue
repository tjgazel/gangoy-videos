<!-- Pacote de pesos de movimento (movimento-real-comfyui · D11): mostra um pacote (`ltx` ou `wan`)
     com chip de estado, botão "Instalar pesos (X GB)" e uma barra por arquivo. O progresso vem do
     evento SSE `modelo_progresso` (`fila.progresso_modelos`, por id de arquivo). Emite `instalado`
     quando o último arquivo termina. -->
<template>
  <v-card v-if="pacote" variant="outlined" class="pa-4 mb-3" :data-testid="`pacote-${pacote.id}`">
    <div class="d-flex flex-wrap align-center ga-2">
      <span class="text-subtitle-1">{{ pacote.nome }}</span>
      <span class="text-caption text-medium-emphasis">{{ tamanho_legivel(pacote.tamanho_bytes) }}</span>
      <ChipStatus :status="estado_pacote" />
      <v-spacer />
      <v-btn
        v-if="(estado_pacote === 'ausente' || estado_pacote === 'parcial') && !instalando"
        size="small"
        variant="tonal"
        :loading="pedindo"
        data-testid="pacote-instalar"
        @click="instalar"
      >
        Instalar pesos ({{ tamanho_legivel(faltam_bytes) }})
      </v-btn>
    </div>

    <div v-for="arquivo in pacote.arquivos" :key="arquivo.id" class="mt-3">
      <div class="text-caption">
        {{ arquivo.nome }} · {{ tamanho_legivel(arquivo.tamanho_bytes) }}
        <span v-if="estado_arquivo(arquivo) === 'instalado'" class="text-success">· instalado</span>
      </div>
      <div v-if="estado_arquivo(arquivo) === 'baixando'" :data-testid="`pacote-progresso-${arquivo.id}`">
        <v-progress-linear color="secondary" height="6" rounded :model-value="percentual(arquivo)" />
        <div class="text-caption mt-1">
          <span :data-testid="`pacote-percentual-${arquivo.id}`">{{ percentual(arquivo) }}%</span>
          · {{ progresso(arquivo)?.fase === 'verificando' ? 'Verificando o arquivo' : 'Baixando' }}
        </div>
      </div>
    </div>

    <v-alert v-if="mensagem_erro" type="error" density="compact" class="mt-3" data-testid="pacote-erro">
      {{ mensagem_erro }}
      <div v-if="sugestao_erro" class="text-caption">{{ sugestao_erro }}</div>
    </v-alert>
    <!-- vozes-padrao · 4.12: configuração do pacote (como a resolução do LTX) dentro do próprio cartão. -->
    <div v-if="$slots.default" class="mt-3" data-testid="pacote-extra">
      <slot />
    </div>
  </v-card>
  <v-alert v-else-if="erro_carga" type="error" density="compact" class="mb-3" data-testid="pacote-erro-carga">
    {{ erro_carga }}
  </v-alert>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { ArquivoPacoteApi, ModeloProgresso, PacoteMovimentoApi } from '@compartilhado/contratos'
import { instalar_pacote_movimento, listar_pacotes_movimento } from '../api'
import { useFilaStore } from '../stores/fila'
import ChipStatus from './base/chip_status.vue'

const props = defineProps<{ pacote_id: string }>()
const emit = defineEmits<{ instalado: [] }>()

const fila = useFilaStore()
const pacote = ref<PacoteMovimentoApi | null>(null)
const erro_carga = ref<string | null>(null)
const pedindo = ref(false)
// Do clique até o último arquivo concluir (ou um erro): cobre o intervalo entre um arquivo e o seguinte.
const instalando = ref(false)
const erro_pedido = ref<string | null>(null)

type EstadoArquivo = 'instalado' | 'ausente' | 'baixando'

function progresso(arquivo: ArquivoPacoteApi): ModeloProgresso | undefined {
  return fila.progresso_modelos[arquivo.id]
}

// O último evento SSE manda; sem evento, vale o estado vindo da API.
function estado_arquivo(arquivo: ArquivoPacoteApi): EstadoArquivo {
  const fase = progresso(arquivo)?.fase
  if (fase === 'baixando' || fase === 'verificando') return 'baixando'
  if (fase === 'concluido') return 'instalado'
  if (fase === 'erro') return 'ausente'
  return arquivo.estado
}

const estados = computed(() => (pacote.value?.arquivos ?? []).map(estado_arquivo))

const faltam_bytes = computed(() =>
  (pacote.value?.arquivos ?? []).reduce((s, a) => (estado_arquivo(a) === 'instalado' ? s : s + a.tamanho_bytes), 0),
)

const todos_instalados = computed(() => estados.value.length > 0 && estados.value.every((e) => e === 'instalado'))

const estado_pacote = computed<'instalado' | 'parcial' | 'ausente' | 'baixando'>(() => {
  if (todos_instalados.value) return 'instalado'
  if (instalando.value || estados.value.includes('baixando')) return 'baixando'
  return estados.value.includes('instalado') ? 'parcial' : 'ausente'
})

const arquivo_com_erro = computed(() => (pacote.value?.arquivos ?? []).find((a) => progresso(a)?.fase === 'erro'))
const mensagem_erro = computed(() => {
  const p = arquivo_com_erro.value ? progresso(arquivo_com_erro.value) : undefined
  if (p) return p.erro ?? 'Não foi possível instalar o pacote.'
  return erro_pedido.value
})
const sugestao_erro = computed(() => (arquivo_com_erro.value ? progresso(arquivo_com_erro.value)?.sugestao : undefined))

function percentual(arquivo: ArquivoPacoteApi): number {
  const p = progresso(arquivo)
  if (!p?.total) return 0
  return Math.max(0, Math.min(100, Math.round(((p.bytes ?? 0) / p.total) * 100)))
}

function tamanho_legivel(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

async function instalar(): Promise<void> {
  if (!pacote.value) return
  pedindo.value = true
  erro_pedido.value = null
  for (const a of pacote.value.arquivos) delete fila.progresso_modelos[a.id]
  try {
    const resposta = await instalar_pacote_movimento(pacote.value.id)
    instalando.value = resposta.estado === 'baixando'
  } catch (e) {
    erro_pedido.value = e instanceof Error ? e.message : 'Não foi possível instalar o pacote.'
  } finally {
    pedindo.value = false
  }
}

// Termina a instalação: tudo instalado (emite) ou erro em algum arquivo (libera o botão).
watch([todos_instalados, arquivo_com_erro], ([completo, com_erro], [completo_antes]) => {
  if (completo && !completo_antes) {
    instalando.value = false
    emit('instalado')
  } else if (com_erro) {
    instalando.value = false
  }
})

onMounted(async () => {
  try {
    const todos = await listar_pacotes_movimento()
    pacote.value = todos.find((p) => p.id === props.pacote_id) ?? null
    if (!pacote.value) erro_carga.value = 'Pacote de movimento não encontrado.'
    else if (pacote.value.estado === 'baixando') instalando.value = true
  } catch {
    erro_carga.value = 'Não foi possível carregar o pacote de movimento.'
  }
})
</script>
