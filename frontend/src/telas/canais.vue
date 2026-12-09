<!-- estudio-base · 4.2 · D9 · Tela Canais: cabeçalho com "Novo canal", grade de cards e os estados de
     carregamento, vazio e erro. Só componentes de `components/ui`, Tailwind e Lucide (sem Vuetify). -->
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertCircle, Plus, RotateCw, Tv } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import CardCanal from '../componentes/canal/card_canal.vue'
import DialogoNovoCanal from '../componentes/canal/dialogo_novo_canal.vue'
import type { Canal } from '../api'
import { useCanaisStore } from '../stores/canais'

const store = useCanaisStore()
const router = useRouter()
const rota = useRoute()
const dialogo = ref(false)

// estudio-base · 4.7 · `?novo=1` (vindo do "Criar primeiro canal" do Início) abre o diálogo de novo canal;
// a query sai da URL para o diálogo não reabrir ao voltar.
watch(
  () => rota.query.novo,
  (novo) => {
    if (novo !== '1') return
    dialogo.value = true
    const { novo: _n, ...resto } = rota.query
    void router.replace({ query: resto })
  },
  { immediate: true },
)
const carregou = ref(false)

async function carregar(): Promise<void> {
  await store.carregar_lista()
  carregou.value = true
}

function abrir_canal(canal: Canal): void {
  void router.push(`/canais/${canal.id}`)
}

onMounted(carregar)
</script>

<template>
  <div class="estudio mx-auto flex w-full max-w-7xl flex-col gap-8 p-6 md:p-8" data-testid="tela-canais">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="grid gap-1">
        <h1 class="text-2xl font-semibold tracking-tight">Canais</h1>
        <p class="text-sm text-muted-foreground">Um canal por público. Cada série vira uma playlist.</p>
      </div>
      <Button @click="dialogo = true"><Plus aria-hidden="true" />Novo canal</Button>
    </header>

    <!-- Carregando -->
    <div
      v-if="!carregou || (store.carregando && store.lista.length === 0)"
      class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
      aria-busy="true"
    >
      <div v-for="i in 4" :key="i" class="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <Skeleton class="size-14 rounded-lg" />
        <Skeleton class="h-4 w-2/3" />
        <Skeleton class="h-3 w-1/2" />
      </div>
    </div>

    <!-- Erro -->
    <div
      v-else-if="store.erro && store.lista.length === 0"
      role="alert"
      class="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-12 text-center"
    >
      <AlertCircle class="size-8 text-destructive" aria-hidden="true" />
      <p class="text-sm">{{ store.erro }}</p>
      <Button variant="outline" @click="carregar"><RotateCw aria-hidden="true" />Tentar de novo</Button>
    </div>

    <!-- Vazio -->
    <div
      v-else-if="store.lista.length === 0"
      class="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center"
    >
      <div class="flex size-12 items-center justify-center rounded-full bg-muted">
        <Tv class="size-6 text-muted-foreground" aria-hidden="true" />
      </div>
      <div class="grid gap-1">
        <p class="font-medium">Nenhum canal ainda</p>
        <p class="max-w-sm text-sm text-muted-foreground">
          Crie um canal para cada público. As séries do canal viram playlists no YouTube.
        </p>
      </div>
      <Button @click="dialogo = true"><Plus aria-hidden="true" />Criar primeiro canal</Button>
    </div>

    <!-- Lista -->
    <div v-else class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      <CardCanal v-for="canal in store.lista" :key="canal.id" :canal="canal" />
    </div>

    <DialogoNovoCanal v-model:open="dialogo" @criado="abrir_canal" />
  </div>
</template>
