<template>
  <v-card
    v-if="mostrar && logs.length > 0"
    flat
    border
    class="mt-4 mb-2"
    color="black"
  >
    <v-card-title class="d-flex justify-space-between align-center py-2 px-4" style="font-size: 0.7rem; color: #aaa;">
      <span>DEBUG CONSOLE (SSE / Sistema)</span>
      <v-btn
        :icon="mdiDeleteSweep"
        aria-label="Limpar console de depuração"
        size="x-small"
        variant="text"
        @click="clear"
      />
    </v-card-title>
    <v-card-text class="pa-0" style="max-height: 200px; overflow-y: auto; font-family: monospace; font-size: 0.7rem;">
      <div v-for="(log, i) in logs" :key="i" class="px-3 py-1 border-bottom" :class="log.type === 'error' ? 'text-error' : 'text-primary'">
        <span class="text-caption text-grey">{{ log.timestamp }}</span>: {{ log.message }}
      </div>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { mdiDeleteSweep } from '@mdi/js'

interface LogEntry {
  timestamp: string
  message: string
  type: 'info' | 'error' | 'success' | 'warn'
}

// Console de debug só existe no modo de desenvolvimento (build de produção não mostra nada).
const mostrar = import.meta.env.DEV
const logs = ref<LogEntry[]>([])

function addLog(message: string, type: LogEntry['type'] = 'info') {
  logs.value.push({
    timestamp: new Date().toLocaleTimeString(),
    message,
    type
  })
  // Mantém apenas os últimos 50
  if (logs.value.length > 50) logs.value.shift()
}

function clear() {
  logs.value = []
}

// Listener global para logs de console via interceptação (requer configuração extra, 
// mas podemos expor isso via um singleton simples ou providenciado pelo window).
// Como solução simples para o usuário, vamos expor uma função no window.
onMounted(() => {
  (window as any).addDebugLog = (msg: string, type: any) => addLog(msg, type)
})
</script>