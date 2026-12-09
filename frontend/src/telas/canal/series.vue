<!-- estudio-base · 4.4 · D9 · Aba Séries do canal: busca por título (ignora maiúsculas e acentos), botão
     "Nova série" (wizard em /canais/<id>/series/nova) e grade de cards com os 6 pontos de etapa. Lógica de busca
     e de carga dos pipelines vinda da antiga `telas/projetos.vue`: o pipeline de cada série é carregado depois da
     lista (allSettled), e uma falha deixa só a barra daquele card neutra. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { AlertCircle, Clapperboard, Plus, RotateCw, Search } from '@lucide/vue'
import type { Etapa } from '@compartilhado/contratos'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { listar_series, obter_pipeline, type Projeto } from '../../api'
import CardSerie from '../../componentes/canal/card_serie.vue'

const props = defineProps<{ canal_id: string }>()

const lista = ref<Projeto[]>([])
const etapas_por_serie = ref<Record<string, Etapa[]>>({})
const carregando = ref(true)
const falhou = ref(false)
const busca = ref('')

const rota_nova = computed(() => `/canais/${props.canal_id}/series/nova`)

// Ignora maiúsculas e acentos.
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

const filtradas = computed(() => {
  const termo = normalizar(busca.value)
  return termo ? lista.value.filter((s) => normalizar(s.titulo).includes(termo)) : lista.value
})

async function carregar_pipelines(series: Projeto[]): Promise<void> {
  const resultados = await Promise.allSettled(series.map((s) => obter_pipeline(s.id)))
  const mapa: Record<string, Etapa[]> = {}
  resultados.forEach((r, i) => {
    if (r.status === 'fulfilled') mapa[series[i].id] = r.value.etapas
  })
  etapas_por_serie.value = mapa
}

async function carregar(): Promise<void> {
  carregando.value = true
  falhou.value = false
  try {
    lista.value = await listar_series(props.canal_id)
  } catch {
    lista.value = []
    falhou.value = true
  } finally {
    carregando.value = false
  }
  if (lista.value.length > 0) await carregar_pipelines(lista.value)
}

watch(() => props.canal_id, () => void carregar(), { immediate: true })
</script>

<template>
  <div data-testid="aba-series" class="flex flex-col gap-6">
    <!-- Barra: busca e nova série -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="relative w-full max-w-sm">
        <Search class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          v-model="busca"
          type="search"
          placeholder="Buscar por título"
          aria-label="Buscar série por título"
          data-testid="busca-series"
          class="pl-9"
          :disabled="carregando || falhou || lista.length === 0"
        />
      </div>
      <RouterLink :to="rota_nova" :class="cn(buttonVariants({ variant: 'default' }))" data-testid="btn-nova-serie">
        <Plus aria-hidden="true" />Nova série
      </RouterLink>
    </div>

    <!-- Carregando -->
    <div v-if="carregando" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" data-testid="series-carregando">
      <div v-for="n in 3" :key="n" class="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <Skeleton class="h-5 w-2/3" />
        <Skeleton class="h-3.5 w-1/2" />
        <Skeleton class="h-6 w-full" />
      </div>
    </div>

    <!-- Erro -->
    <div
      v-else-if="falhou"
      role="alert"
      data-testid="series-erro"
      class="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center"
    >
      <AlertCircle class="size-8 text-muted-foreground" aria-hidden="true" />
      <p class="text-lg font-semibold">Não foi possível carregar as séries</p>
      <p class="max-w-sm text-sm text-muted-foreground">Verifique se o app terminou de iniciar e tente de novo.</p>
      <Button variant="outline" @click="carregar"><RotateCw aria-hidden="true" />Tentar de novo</Button>
    </div>

    <!-- Vazio -->
    <div
      v-else-if="lista.length === 0"
      data-testid="series-vazio"
      class="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center"
    >
      <Clapperboard class="size-8 text-muted-foreground" aria-hidden="true" />
      <p class="text-lg font-semibold">Nenhuma série neste canal</p>
      <p class="max-w-sm text-sm text-muted-foreground">Comece pela ideia da primeira série; o enredo é gerado em seguida.</p>
      <RouterLink :to="rota_nova" :class="cn(buttonVariants({ variant: 'default', size: 'lg' }))" data-testid="btn-criar-primeira">
        <Plus aria-hidden="true" />Criar primeira série
      </RouterLink>
    </div>

    <!-- Sem resultado da busca -->
    <p v-else-if="filtradas.length === 0" data-testid="busca-sem-resultado" class="py-8 text-center text-sm text-muted-foreground">
      Nenhuma série com esse título.
    </p>

    <!-- Grade -->
    <div v-else data-testid="lista-series" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <CardSerie v-for="s in filtradas" :key="s.id" :serie="s" :etapas="etapas_por_serie[s.id]" />
    </div>
  </div>
</template>
