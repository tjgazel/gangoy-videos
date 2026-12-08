<!-- Escolha do visual do projeto: quatro cards (nome + descrição); o que falta baixar mostra o tamanho e "Baixar agora". -->
<template>
  <div>
    <v-row>
      <v-col v-for="v in visuais" :key="v.id" cols="12" md="6">
        <v-card
          :data-testid="`card-visual-${v.id}`"
          :aria-pressed="v.id === modelValue ? 'true' : 'false'"
          :color="v.id === modelValue ? 'primary' : undefined"
          :variant="v.id === modelValue ? 'tonal' : 'outlined'"
          :class="{ 'border-primary border-md': v.id === modelValue }"
          class="h-100"
          @click="emit('update:modelValue', v.id)"
        >
          <v-card-title class="d-flex align-center">
            <span>{{ v.nome }}</span>
            <v-spacer />
            <v-icon v-if="v.id === modelValue" :icon="mdiCheckCircle" />
          </v-card-title>
          <v-card-text>
            <div>{{ v.descricao }}</div>
            <div v-if="v.faltando.length" class="mt-2 text-caption">
              Precisa baixar {{ tamanho_legivel(v.tamanho_faltando) }}
              <div v-if="baixando[v.id]" class="mt-1" :data-testid="`progresso-visual-${v.id}`">
                <v-progress-linear
                  :model-value="percentual(v) ?? undefined" :indeterminate="percentual(v) === null" color="primary"
                />
                <span v-if="percentual(v) !== null">Baixando {{ percentual(v) }}%</span>
              </div>
              <v-btn
                v-else size="small" variant="outlined" class="mt-1 ml-2"
                @click.stop="baixar(v)"
              >Baixar agora</v-btn>
            </div>
            <div v-if="erros[v.id]" class="text-error text-caption mt-1">{{ erros[v.id] }}</div>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
    <div v-if="!modelValue || modelValue === 'personalizado'" class="text-caption text-medium-emphasis mt-2">
      Visual personalizado (ajustado em Avançado)
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { mdiCheckCircle } from '@mdi/js'
import { instalar_modelo, instalar_pacote_movimento, listar_visuais, type Visual } from '../../api'
import { useFilaStore } from '../../stores/fila'

defineProps<{ modelValue: string | null }>()
const emit = defineEmits<{ 'update:modelValue': [id: string] }>()

const visuais = ref<Visual[]>([])
const baixando = ref<Record<string, boolean>>({})
const erros = ref<Record<string, string>>({})
const fila = useFilaStore()

// Progresso real pelo SSE `modelo_progresso` (`fila.progresso_modelos`, por id de arquivo), somado
// sobre os itens que faltam no visual; null enquanto nenhum evento chegou.
function percentual(v: Visual): number | null {
  let bytes = 0
  let total = 0
  for (const item of v.faltando) {
    const p = fila.progresso_modelos[item.id]
    if (!p) continue
    total += p.total ?? item.tamanho_bytes
    bytes += p.fase === 'concluido' ? (p.total ?? item.tamanho_bytes) : (p.bytes ?? 0)
  }
  return total > 0 ? Math.max(0, Math.min(100, Math.round((bytes / total) * 100))) : null
}

// Ao concluir (ou falhar) todos os itens do visual em download, recarrega a lista.
watch(
  () => visuais.value.filter((v) => baixando.value[v.id]).map((v) => v.faltando.map((i) => fila.progresso_modelos[i.id]?.fase ?? '').join(',')),
  async () => {
    for (const v of visuais.value) {
      if (!baixando.value[v.id]) continue
      const fases = v.faltando.map((i) => fila.progresso_modelos[i.id]?.fase)
      const erro = v.faltando.find((i) => fila.progresso_modelos[i.id]?.fase === 'erro')
      if (erro) {
        erros.value[v.id] = fila.progresso_modelos[erro.id]?.erro ?? 'Não foi possível baixar.'
        baixando.value[v.id] = false
      } else if (fases.length && fases.every((f) => f === 'concluido')) {
        baixando.value[v.id] = false
        await carregar()
      }
    }
  },
)

function tamanho_legivel(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`
}

async function carregar(): Promise<void> {
  try {
    visuais.value = await listar_visuais()
  } catch (e) {
    erros.value.lista = e instanceof Error ? e.message : 'Não foi possível carregar os visuais.'
  }
}

// Itens do checkpoint/LoRA são modelos do catálogo; os demais são arquivos do pacote de movimento.
// O download segue em segundo plano: o progresso e o fim chegam pelo SSE (ver o watch acima).
async function baixar(v: Visual): Promise<void> {
  baixando.value[v.id] = true
  delete erros.value[v.id]
  for (const item of v.faltando) delete fila.progresso_modelos[item.id]
  try {
    let pacote = false
    for (const item of v.faltando) {
      if (item.id === v.checkpoint || item.id === v.lora) await instalar_modelo(item.id)
      else pacote = true
    }
    if (pacote && v.modelo_movimento) await instalar_pacote_movimento(v.modelo_movimento)
  } catch (e) {
    erros.value[v.id] = e instanceof Error ? e.message : 'Não foi possível baixar.'
    baixando.value[v.id] = false
  }
}

onMounted(carregar)
</script>
