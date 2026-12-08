<!-- Dock de jobs no rodapé: job ativo com rótulo amigável e chip de
     status; o botão "Fila" abre o painel (v-menu para cima) com a lista e o "retomar"; ao
     concluir ou falhar, um toast com ação "Ver fila" aparece acima do dock. -->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { mdiAlertCircle, mdiCheckCircle, mdiClose, mdiInbox } from '@mdi/js'
import { useFilaStore, type JobFila } from '../stores/fila'
import { rotulo_job } from '../rotulos'
import ProgressoJob from './base/progresso_job.vue'
import GavetaFila from './gaveta_fila.vue'

const fila = useFilaStore()
const router = useRouter()
const painel_visivel = ref(false)

// Toast local: mensagem + ação, some sozinho após alguns segundos.
let desligar: (() => void) | null = null
const aviso = ref<{ mensagem: string; sucesso: boolean } | null>(null)
let temporizador_aviso: number | null = null

function notificar(mensagem: string, sucesso: boolean): void {
  aviso.value = { mensagem, sucesso }
  if (temporizador_aviso !== null) window.clearTimeout(temporizador_aviso)
  // 7 s: tempo de ler e clicar na ação antes de o aviso sumir.
  temporizador_aviso = window.setTimeout(() => {
    aviso.value = null
    temporizador_aviso = null
  }, 7000)
}

const total_fila = computed(() => fila.pendentes.length + fila.ativos.length)

function ver_erros(): void {
  void router.push({ path: '/jobs', query: { status: 'erro' } })
}

function ver_jobs(): void {
  void router.push('/jobs')
}

const resumo = computed(() =>
  fila.pendentes.length > 0 ? `${fila.pendentes.length} job(s) na fila` : 'Nenhum job na fila',
)

// Toast com ação quando o job conclui (ou falha): só na transição de status,
// para o carregamento inicial não disparar toasts antigos.
function ao_mudar(job: JobFila, anterior: string | null): void {
  const terminou = job.status === 'concluido' || job.status === 'erro'
  if (!terminou || anterior === job.status) return
  const sucesso = job.status === 'concluido'
  const nome = rotulo_job(job.nome)
  notificar(
    sucesso
      ? `Job “${nome}” concluído.`
      : `Job “${nome}” falhou${job.mensagem ? `: ${job.mensagem}` : '.'}`,
    sucesso,
  )
}

function cancelar_ativo(): void {
  const ativo = fila.ativos[0]
  if (!ativo) return
  fila.cancelar(ativo.id).catch(() => {
    notificar(`Não foi possível cancelar “${rotulo_job(ativo.nome)}”.`, false)
  })
}

onMounted(() => {
  void fila.carregar()
  fila.conectar()
  desligar = fila.observar(ao_mudar)
})

onUnmounted(() => {
  desligar?.()
  desligar = null
  if (temporizador_aviso !== null) window.clearTimeout(temporizador_aviso)
  temporizador_aviso = null
})
</script>

<template>
  <v-footer app :height="40" color="surface" border class="pa-0 overflow-hidden" data-testid="barra-global">
    <!-- Toast com ação (mensagem + "Ver fila"), acima do dock. -->
    <v-card
      v-if="aviso"
      class="toast-aviso"
      :color="aviso.sucesso ? 'success' : 'error'"
      data-testid="toast-fila"
    >
      <div class="d-flex align-center ga-3 ps-3 pe-1 py-2">
        <v-icon :icon="aviso.sucesso ? mdiCheckCircle : mdiAlertCircle" size="18" class="text-white" />
        <span class="text-body-2 text-white flex-grow-1" data-testid="toast-mensagem">
          {{ aviso.mensagem }}
        </span>
        <v-btn size="x-small" variant="text" color="white" data-testid="toast-ver-fila" @click="painel_visivel = true">
          Ver fila
        </v-btn>
        <v-btn size="x-small" variant="text" color="white" data-testid="toast-ver-jobs" @click="ver_jobs">
          Ver jobs
        </v-btn>
      </div>
    </v-card>

    <div class="d-flex align-center px-3 ga-3 w-100">
      <div
        v-if="fila.ativos.length > 0"
        class="d-flex align-center ga-2 flex-grow-1"
        style="max-width: 520px"
        data-testid="barra-job-ativo"
      >
        <ProgressoJob class="flex-grow-1" compacto :job="fila.ativos[0]" @cancelar="cancelar_ativo" />
        <v-chip v-if="fila.ativos[0].gpu" size="x-small" variant="outlined" color="primary" data-testid="barra-job-gpu">
          {{ fila.ativos[0].gpu }}
        </v-chip>
      </div>
      <span v-else class="text-body-2" data-testid="barra-resumo">{{ resumo }}</span>
      <v-spacer />
      <v-chip
        v-if="fila.estado_conexao === 'caiu'"
        size="x-small"
        color="error"
        variant="tonal"
        data-testid="barra-conexao"
      >
        Desconectado
      </v-chip>
      <v-chip
        v-if="fila.com_erro.length > 0"
        size="small"
        color="error"
        variant="flat"
        :prepend-icon="mdiAlertCircle"
        data-testid="alerta-erros"
        @click="ver_erros"
      >
        {{ fila.com_erro.length }} com erro
      </v-chip>
      <v-menu v-model="painel_visivel" location="top end" :close-on-content-click="false">
        <template #activator="{ props: ativador }">
          <v-btn
            v-bind="ativador"
            size="small"
            variant="text"
            aria-label="Abrir a fila de jobs"
            data-testid="abrir-painel"
          >
            <v-icon :icon="mdiInbox" size="18" class="me-1" />
            Fila ({{ total_fila }})
          </v-btn>
        </template>
        <v-card min-width="320" max-width="420" max-height="65vh" class="overflow-auto" data-testid="painel-fila">
          <v-card-subtitle class="d-flex justify-space-between align-center py-1">
            <span class="text-subtitle-2">Fila de jobs</span>
            <v-btn
              size="x-small"
              variant="text"
              :icon="mdiClose"
              aria-label="Fechar a fila de jobs"
              data-testid="fechar-painel"
              @click="painel_visivel = false"
            />
          </v-card-subtitle>
          <v-divider />
          <v-card-text class="py-3">
            <GavetaFila @erro="(m) => notificar(m, false)" />
          </v-card-text>
        </v-card>
      </v-menu>
    </div>
  </v-footer>
</template>

<style scoped>
.toast-aviso {
  position: fixed;
  right: 16px;
  bottom: 52px;
  z-index: 2402;
  max-width: min(420px, calc(100vw - 32px));
  border-radius: 8px;
}
</style>
