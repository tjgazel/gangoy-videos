<script setup lang="ts">
// Passo Técnica do wizard de novo projeto: modelo Ollama instalado, resolução e estilo (LoRA).
// Sem Ollama, só o seletor de modelo mostra o erro com a sugestão; o resto do passo segue disponível.
import { computed, onMounted, ref, watch } from 'vue'
import { listar_loras, listar_modelos_ollama, type ErroApi } from '../../api'
import { campos_do_modo, ITENS_MODO as ITENS_MODO_BASE, valor_do_modo } from '../../modo_video'
import estado_tela from '../base/estado_tela.vue'
import CardsVisual from './cards_visual.vue'

interface Tecnica {
  modelo: string
  resolucao: '720p' | '1080p'
  estilo: string | null
  modo_video: 'ken_burns' | 'movimento'
  modelo_movimento: 'ltx' | 'wan'
  max_min_episodio: number
  visual: string | null
}

const props = withDefaults(defineProps<{ modelValue: Tecnica; modoVoz?: 'narrado' | 'personagens' }>(), {
  modoVoz: 'narrado',
})
const emit = defineEmits<{
  'update:modelValue': [valor: Tecnica]
  'update:modoVoz': [valor: 'narrado' | 'personagens']
  valido: [valor: boolean]
}>()

const RESOLUCOES = ['720p', '1080p']
const ITENS_VOZ = [
  { title: 'Um narrador', value: 'narrado' },
  { title: 'Uma voz por personagem', value: 'personagens' },
]
const ITENS_MODO = ITENS_MODO_BASE.map((i) => ({ title: i.titulo, value: i.valor }))

const carregando = ref(true)
const erro = ref<string | null>(null)
const sugestao = ref<string | undefined>(undefined)
const modelos = ref<Array<{ nome: string; tamanho_bytes: number | null }>>([])
const loras = ref<string[]>([])

function formatar_tamanho(bytes: number | null): string {
  if (bytes == null) return ''
  return `${(bytes / 1_000_000_000).toFixed(1).replace('.', ',')} GB`
}

const itens_modelo = computed(() =>
  modelos.value.map((m) => ({
    title: m.tamanho_bytes == null ? m.nome : `${m.nome} (${formatar_tamanho(m.tamanho_bytes)})`,
    value: m.nome,
  })),
)

const itens_estilo = computed(() => [
  { title: 'Sem estilo', value: null as string | null },
  ...loras.value.map((l) => ({ title: l, value: l as string | null })),
])

const minutos_valido = computed(() => {
  const n = props.modelValue.max_min_episodio
  if (n == null) return true // ausente: vale o padrão do backend (5)
  return Number.isInteger(n) && n >= 3 && n <= 10
})
const valido = computed(() => !erro.value && props.modelValue.modelo.trim().length > 0 && minutos_valido.value)
watch(valido, (v) => emit('valido', v), { immediate: true })

function atualizar(parcial: Partial<Tecnica>): void {
  emit('update:modelValue', { ...props.modelValue, ...parcial })
}

// Converte o item escolhido nos dois campos do projeto (modo_video, modelo_movimento).
// Mudar qualquer campo técnico em "Avançado" passa o visual a 'personalizado'.
function escolher_modo(valor: string | null): void {
  const campos = valor ? campos_do_modo(valor) : null
  if (campos) atualizar({ ...campos, visual: 'personalizado' })
}
const modo_atual = computed(() => valor_do_modo(props.modelValue.modo_video, props.modelValue.modelo_movimento))

async function carregar_modelos(): Promise<void> {
  carregando.value = true
  erro.value = null
  sugestao.value = undefined
  try {
    modelos.value = await listar_modelos_ollama()
  } catch (e: unknown) {
    modelos.value = []
    erro.value = e instanceof Error ? e.message : 'Não foi possível listar os modelos do Ollama.'
    sugestao.value = (e as ErroApi).sugestao
  } finally {
    carregando.value = false
  }
}

async function carregar_loras(): Promise<void> {
  try {
    loras.value = await listar_loras()
  } catch {
    loras.value = [] // sem LoRAs, resta "Sem estilo"
  }
}

onMounted(() => {
  if (!RESOLUCOES.includes(props.modelValue.resolucao)) atualizar({ resolucao: '720p' })
  void carregar_modelos()
  void carregar_loras()
})
// O erro do modelo só aparece depois de o usuário sair do seletor sem escolher.
const modelo_tocado = ref(false)
</script>

<template>
  <div data-testid="passo-tecnica">
    <estado_tela v-if="carregando" estado="carregando" />
    <estado_tela
      v-else-if="erro"
      estado="erro"
      :mensagem="erro"
      :sugestao="sugestao"
      data-testid="modelos-erro"
      @tentar="carregar_modelos"
    />
    <v-alert
      v-else-if="modelos.length === 0"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-4"
      data-testid="sem-modelos"
    >
      Nenhum modelo instalado no Ollama. Instale um (por exemplo, com "ollama pull") e tente de novo.
      <template #append>
        <v-btn size="small" variant="text" @click="carregar_modelos">Tentar de novo</v-btn>
      </template>
    </v-alert>
    <v-select
      v-else
      :model-value="modelValue.modelo || null"
      :items="itens_modelo"
      label="Modelo Ollama *"
      :error-messages="modelValue.modelo || !modelo_tocado ? [] : ['Escolha um modelo.']"
      @blur="modelo_tocado = true"
      data-testid="campo-modelo"
      class="mb-2"
      @update:model-value="atualizar({ modelo: String($event ?? '') })"
    />

    <v-row dense>
      <v-col cols="12">
        <v-select
          :model-value="modelValue.resolucao"
          :items="RESOLUCOES"
          label="Resolução"
          data-testid="campo-resolucao"
          @update:model-value="atualizar({ resolucao: $event as Tecnica['resolucao'] })"
        />
      </v-col>
    </v-row>
    <cards-visual
      :model-value="modelValue.visual"
      class="mb-2"
      @update:model-value="atualizar({ visual: $event })"
    />
    <v-expansion-panels class="mb-2">
      <v-expansion-panel title="Avançado" data-testid="painel-avancado">
        <v-expansion-panel-text>
          <v-select
            :model-value="modelValue.estilo"
            :items="itens_estilo"
            label="Estilo"
            data-testid="campo-estilo"
            @update:model-value="atualizar({ estilo: ($event as string | null) ?? null, visual: 'personalizado' })"
          />
          <v-select
            :model-value="modo_atual"
            :items="ITENS_MODO"
            label="Modo de vídeo"
            hint="Os pesos dos modelos de movimento são instalados na etapa Render ou em Sistema."
            persistent-hint
            data-testid="campo-modo-video"
            class="mt-2"
            @update:model-value="escolher_modo"
          />
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
    <v-select
      :model-value="modoVoz"
      :items="ITENS_VOZ"
      label="Vozes"
      data-testid="campo-vozes"
      class="mt-2"
      @update:model-value="emit('update:modoVoz', $event as 'narrado' | 'personagens')"
    />
    <v-text-field
      :model-value="modelValue.max_min_episodio"
      type="number"
      label="Minutos por episódio"
      hint="Alvo; cada episódio fica entre 1 min a menos e 1 min a mais"
      persistent-hint
      min="3"
      max="10"
      :error-messages="minutos_valido ? [] : ['Informe um número inteiro de 3 a 10.']"
      data-testid="campo-max-min-episodio"
      class="mt-2"
      @update:model-value="atualizar({ max_min_episodio: Number($event) })"
    />
  </div>
</template>
