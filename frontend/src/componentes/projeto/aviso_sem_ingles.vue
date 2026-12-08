<script setup lang="ts">
// Aviso do 409 `prompt_sem_ingles` (4.6): o render não vai ao ComfyUI sem o prompt em inglês.
// "Completar as traduções" enfileira o job `traducao:<projeto>`; ao terminar, recarrega o projeto
// e emite `concluido` para a tela limpar o erro.
import { computed, onBeforeUnmount, ref } from 'vue'
import { completar_traducoes } from '../../api'
import { useFilaStore } from '../../stores/fila'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

const props = defineProps<{ projeto_id: string; mensagem?: string }>()
const emit = defineEmits<{ (e: 'concluido'): void }>()

const fila = useFilaStore()
const enviando = ref(false)
const referencia = computed(() => `traducao:${props.projeto_id}`)
const ativo = computed(
  () =>
    enviando.value ||
    fila.jobs.some((j) => j.referencia === referencia.value && (j.status === 'pendente' || j.status === 'executando')),
)

const desligar = fila.observar((job, anterior) => {
  if (job.referencia !== referencia.value) return
  if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) {
    void useProjetoAtualStore().recarregar()
    emit('concluido')
  }
})
onBeforeUnmount(desligar)

async function completar(): Promise<void> {
  if (ativo.value) return
  enviando.value = true
  try {
    const { jobs } = await completar_traducoes(props.projeto_id)
    for (const j of jobs ?? []) fila.aplicar(j as never)
  } catch {
    // Falha de rede: o botão volta ao normal e o usuário pode tentar de novo.
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <v-alert type="warning" variant="tonal" density="compact" class="mb-4" data-testid="aviso-sem-ingles">
    <div class="font-weight-medium">{{ mensagem ?? 'Preencha o prompt em inglês antes de renderizar.' }}</div>
    <v-btn
      class="mt-2"
      size="small"
      color="primary"
      variant="flat"
      :loading="ativo"
      :disabled="ativo"
      data-testid="completar-traducoes"
      @click="completar"
    >
      {{ ativo ? 'Completando as traduções…' : 'Completar as traduções' }}
    </v-btn>
  </v-alert>
</template>
