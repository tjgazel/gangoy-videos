<script setup lang="ts">
// Memória da história de um episódio concluído: seção recolhível com o texto editável.
// Enquanto o job de memória roda (`escrevendo`), mostra o aviso em vez do campo.
import { computed, ref, watch } from 'vue'
import { salvar_memoria } from '../../api'

const props = defineProps<{
  projeto_id: string
  numero: number
  memoria: string | null
  escrevendo: boolean
}>()
const emit = defineEmits<{ salvo: [] }>()

const texto = ref(props.memoria ?? '')
watch(
  () => props.memoria,
  (v) => (texto.value = v ?? ''),
)
const alterada = computed(() => texto.value !== (props.memoria ?? ''))
const salvando = ref(false)
const erro = ref<string | null>(null)

async function salvar(): Promise<void> {
  erro.value = null
  salvando.value = true
  try {
    await salvar_memoria(props.projeto_id, props.numero, texto.value)
    emit('salvo')
  } catch (e: unknown) {
    erro.value = e instanceof Error ? e.message : 'Falha ao salvar a memória.'
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <v-expansion-panels class="mt-2" data-testid="memoria-episodio" @click.stop>
    <v-expansion-panel title="Memória da história" eager>
      <v-expansion-panel-text>
        <p v-if="escrevendo" class="text-body-2 mb-0" data-testid="memoria-escrevendo">Escrevendo a memória…</p>
        <template v-else>
          <v-textarea
            v-model="texto"
            label="Memória da história"
            counter="2000"
            maxlength="2000"
            rows="3"
            auto-grow
            variant="outlined"
            data-testid="campo-memoria"
          />
          <p v-if="erro" class="text-body-2 text-error" data-testid="memoria-erro">{{ erro }}</p>
          <div class="d-flex justify-end">
            <v-btn
              color="primary"
              variant="tonal"
              :loading="salvando"
              :disabled="!alterada || salvando"
              data-testid="btn-salvar-memoria"
              @click.stop="salvar"
            >
              Salvar memória
            </v-btn>
          </div>
        </template>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>
