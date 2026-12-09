<!-- estudio-base · 4.3 · D9 · Aba Visão geral do canal: números (séries e referências) e as séries recentes
     (até 5, com data relativa e link para /projetos/<id>). Sem séries, oferece "Criar primeira série". -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { AlertCircle, ChevronRight, Clapperboard, ListVideo, Plus, RotateCw, Telescope } from '@lucide/vue'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { listar_series, type CanalDetalhado, type Projeto } from '../../api'

const props = defineProps<{ canal: CanalDetalhado }>()

const series = ref<Projeto[]>([])
const carregando = ref(true)
const erro = ref<string | null>(null)

async function carregar(): Promise<void> {
  carregando.value = true
  erro.value = null
  try {
    series.value = await listar_series(props.canal.id)
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao carregar as séries.'
  } finally {
    carregando.value = false
  }
}

watch(() => props.canal.id, () => void carregar(), { immediate: true })

// A API já devolve da mais recente para a mais antiga; reordenamos pela última atualização.
const recentes = computed(() => [...series.value].sort((a, b) => b.atualizado_em - a.atualizado_em).slice(0, 5))

// Episódios: o Projeto (série) não traz contagem de episódios hoje, então o cartão fica de fora.
// Quando `listar_series` passar a trazer `num_episodios`, some aqui e mostre um terceiro número.
const numeros = computed(() => [
  { chave: 'num-series', rotulo: series.value.length === 1 ? 'Série' : 'Séries', valor: series.value.length, icone: ListVideo },
  {
    chave: 'num-referencias',
    rotulo: props.canal.referencias.length === 1 ? 'Referência' : 'Referências',
    valor: props.canal.referencias.length,
    icone: Telescope,
  },
])

const relativo = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
const UNIDADES: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000_000],
  ['month', 2_592_000_000],
  ['week', 604_800_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
]
function data_relativa(ms: number): string {
  const diff = ms - Date.now()
  for (const [unidade, tamanho] of UNIDADES) {
    if (Math.abs(diff) >= tamanho) return relativo.format(Math.round(diff / tamanho), unidade)
  }
  return 'agora há pouco'
}
</script>

<template>
  <div class="flex flex-col gap-6" data-testid="aba-visao-geral">
    <!-- Números -->
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="n in numeros" :key="n.chave" class="flex items-center gap-4 rounded-xl border bg-card p-5">
        <div class="flex size-10 items-center justify-center rounded-lg bg-muted">
          <component :is="n.icone" class="size-5 text-muted-foreground" aria-hidden="true" />
        </div>
        <div class="grid">
          <Skeleton v-if="carregando && n.chave === 'num-series'" class="h-7 w-8" />
          <span v-else :data-testid="n.chave" class="text-2xl font-semibold tabular-nums">{{ n.valor }}</span>
          <span class="text-xs text-muted-foreground">{{ n.rotulo }}</span>
        </div>
      </div>
    </div>

    <!-- Séries recentes -->
    <section class="flex flex-col gap-3">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-sm font-semibold">Séries recentes</h2>
        <RouterLink
          v-if="series.length > 0"
          :to="`/canais/${canal.id}/series`"
          class="text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          Ver todas
        </RouterLink>
      </div>

      <div v-if="carregando" class="grid gap-2" aria-busy="true">
        <Skeleton v-for="i in 3" :key="i" class="h-14 w-full rounded-lg" />
      </div>

      <div
        v-else-if="erro"
        role="alert"
        class="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-10 text-center"
      >
        <AlertCircle class="size-6 text-destructive" aria-hidden="true" />
        <p class="text-sm">{{ erro }}</p>
        <Button variant="outline" size="sm" @click="carregar"><RotateCw aria-hidden="true" />Tentar de novo</Button>
      </div>

      <div v-else-if="series.length === 0" class="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-14 text-center">
        <div class="flex size-12 items-center justify-center rounded-full bg-muted">
          <Clapperboard class="size-6 text-muted-foreground" aria-hidden="true" />
        </div>
        <div class="grid gap-1">
          <p class="font-medium">Nenhuma série ainda</p>
          <p class="max-w-sm text-sm text-muted-foreground">Cada série do canal vira uma playlist, com seus episódios.</p>
        </div>
        <RouterLink :to="`/canais/${canal.id}/series/nova`" :class="cn(buttonVariants())">
          <Plus aria-hidden="true" />Criar primeira série
        </RouterLink>
      </div>

      <ul v-else class="divide-y overflow-hidden rounded-xl border bg-card">
        <li v-for="s in recentes" :key="s.id">
          <RouterLink
            :to="`/projetos/${s.id}`"
            data-testid="serie-recente"
            class="group flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-accent/40 focus-visible:bg-accent/40"
          >
            <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ s.titulo }}</span>
            <span class="text-xs whitespace-nowrap text-muted-foreground">{{ data_relativa(s.atualizado_em) }}</span>
            <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
          </RouterLink>
        </li>
      </ul>
    </section>
  </div>
</template>
