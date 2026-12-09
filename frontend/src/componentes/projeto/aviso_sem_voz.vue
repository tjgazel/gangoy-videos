<script setup lang="ts">
// voz-exclusiva-personagem · 5.1 · Aviso de personagem sem voz no episódio: no modo "personagens",
// lista quem está sem voz (áudio e vídeo ficam bloqueados, 409 no backend) e leva à aba Personagens.
// Some no modo "narrado" e quando ninguém falta (o getter do store já devolve vazio nesses casos).
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

const store = useProjetoAtualStore()
const router = useRouter()
const nomes = computed<string[]>(() => store.personagens_sem_voz ?? [])

function ir_vozes(): void {
  void router.push(`/projetos/${store.id}/personagens`)
}
</script>

<template>
  <v-alert v-if="nomes.length" type="warning" variant="tonal" density="compact" class="mb-4" data-testid="aviso-sem-voz">
    <div class="font-weight-medium">
      Falta voz para: {{ nomes.join(', ') }}. Áudio e vídeo ficam bloqueados até cada personagem ter uma voz própria.
    </div>
    <v-btn class="mt-2" size="small" color="primary" variant="flat" data-testid="btn-ir-vozes" @click="ir_vozes">
      Escolher vozes
    </v-btn>
  </v-alert>
</template>
