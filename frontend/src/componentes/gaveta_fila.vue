<!-- Gaveta da fila: jobs agrupados por situação, com progresso, cancelar (pendente ou
     executando) e retomar (interrompido). Usada dentro do menu do dock (design D-10). -->
<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useFilaStore, type JobFila } from '../stores/fila'
import { rotulo_referencia } from '../rotulos'
import ProgressoJob from './base/progresso_job.vue'

const emit = defineEmits<{ erro: [mensagem: string] }>()
const fila = useFilaStore()
const router = useRouter()

const grupos = computed(() => {
  const g: Array<{ titulo: string; itens: JobFila[] }> = []
  const adicionar = (titulo: string, itens: JobFila[]): void => {
    if (itens.length > 0) g.push({ titulo, itens })
  }
  adicionar('Em execução', fila.ativos)
  adicionar('Pendentes', fila.pendentes)
  adicionar('Interrompidos', fila.interrompidos)
  adicionar('Com erro', fila.com_erro)
  adicionar('Concluídos', fila.concluidos)
  return g
})

function cancelar(job: JobFila): void {
  fila.cancelar(job.id).catch((e: unknown) => {
    emit('erro', e instanceof Error && e.message ? e.message : 'Não foi possível cancelar o job.')
  })
}

function ver_todos(): void {
  void router.push('/jobs')
}

function retomar(job: JobFila): void {
  fila.retomar(job.id).catch(() => {
    emit('erro', `Não foi possível retomar “${rotulo_referencia(job.referencia, job.nome)}”.`)
  })
}
</script>

<template>
  <div data-testid="gaveta-fila">
    <div v-if="fila.jobs.length === 0" class="text-body-2" data-testid="painel-vazio">
      Nenhum job na fila.
    </div>
    <template v-else>
      <div
        v-for="grupo in grupos"
        :key="grupo.titulo"
        class="mb-3"
        data-testid="painel-grupo"
        :data-grupo="grupo.titulo"
      >
        <div class="text-caption text-medium-emphasis mb-1">
          {{ grupo.titulo }} ({{ grupo.itens.length }})
        </div>
        <template v-for="job in grupo.itens" :key="job.id">
          <div class="d-flex align-center ga-2 py-1" data-testid="painel-job">
            <ProgressoJob class="flex-grow-1" :job="job" @cancelar="cancelar(job)" />
            <v-chip v-if="job.gpu" size="x-small" variant="outlined" data-testid="painel-job-gpu">
              {{ job.gpu }}
            </v-chip>
            <v-btn
              v-if="job.status === 'interrompido' || job.status === 'erro'"
              size="x-small"
              variant="tonal"
              data-testid="retomar-job"
              @click="retomar(job)"
            >
              Retomar
            </v-btn>
          </div>
          <div
            v-if="job.status === 'erro' && job.mensagem"
            class="text-caption ps-4 text-error"
            data-testid="painel-erro-mensagem"
          >
            {{ job.mensagem }}
          </div>
          <div
            v-if="job.status === 'erro' && job.sugestao"
            class="text-caption ps-4"
            data-testid="painel-erro-sugestao"
          >
            {{ job.sugestao }}
          </div>
        </template>
      </div>
    </template>
    <div class="d-flex justify-end">
      <v-btn size="x-small" variant="text" data-testid="ver-todos-jobs" @click="ver_todos">Ver todos</v-btn>
    </div>
  </div>
</template>
