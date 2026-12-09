<!-- estudio-base · 4.7 · D9 · Tela Início: saudação, canais (cards compactos), as 6 séries atualizadas mais
     recentemente (com o canal de cada uma) e os jobs em execução ou na fila (store `fila`, que o dock mantém
     ao vivo pela SSE). Sem canais, o estado vazio leva a /canais?novo=1. Só `components/ui`, Tailwind e Lucide. -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { AlertCircle, ChevronRight, Clapperboard, ListVideo, Loader2, Plus, RotateCw, Tv } from '@lucide/vue'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { listar_projetos, url_logo, type CanalNaLista, type Projeto } from '../api'
import { rotulo_job } from '../rotulos'
import { useCanaisStore } from '../stores/canais'
import { useFilaStore, type JobFila } from '../stores/fila'

const canais = useCanaisStore()
const fila = useFilaStore()
const router = useRouter()

const carregou = ref(false)
const projetos = ref<Projeto[]>([])
const erro_series = ref<string | null>(null)

async function carregar_series(): Promise<void> {
  erro_series.value = null
  try {
    projetos.value = await listar_projetos()
  } catch (e) {
    erro_series.value = e instanceof Error ? e.message : 'Erro ao carregar as séries.'
  }
}

async function carregar(): Promise<void> {
  await Promise.all([canais.carregar_lista(), carregar_series(), fila.carregar()])
  carregou.value = true
}

onMounted(carregar)

const saudacao = computed(() => {
  const hora = new Date().getHours()
  if (hora < 12) return 'Bom dia'
  if (hora < 18) return 'Boa tarde'
  return 'Boa noite'
})

// As 6 séries atualizadas mais recentemente, de todos os canais.
const recentes = computed(() => [...projetos.value].sort((a, b) => b.atualizado_em - a.atualizado_em).slice(0, 6))

// Executando primeiro, depois a fila na ordem em que chegou.
const jobs_fila = computed<JobFila[]>(() => [...fila.ativos, ...fila.pendentes])

const sem_canais = computed(() => carregou.value && !canais.erro && canais.lista.length === 0)

function iniciais(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean)
  const letras = palavras.length > 1 ? [palavras[0][0], palavras[palavras.length - 1][0]] : [palavras[0]?.slice(0, 2) ?? '?']
  return letras.join('').toUpperCase()
}

function logo(canal: CanalNaLista): string | null {
  return canal.marca.logo ? url_logo(canal.id, canal.atualizado_em) : null
}

function num_series(n: number): string {
  return n === 1 ? '1 série' : `${n} séries`
}

function progresso(job: JobFila): number {
  return Math.max(0, Math.min(100, Math.round(job.progresso ?? 0)))
}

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

function criar_primeiro_canal(): void {
  void router.push({ path: '/canais', query: { novo: '1' } })
}
</script>

<template>
  <div class="estudio mx-auto flex w-full max-w-7xl flex-col gap-8 p-6 md:p-8" data-testid="tela-inicio">
    <header class="grid gap-1">
      <h1 class="text-2xl font-semibold tracking-tight">Início</h1>
      <p class="text-sm text-muted-foreground">{{ saudacao }}! Veja seus canais, as séries recentes e o que está na fila.</p>
    </header>

    <!-- Carregando -->
    <div v-if="!carregou" class="flex flex-col gap-8" aria-busy="true">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton v-for="i in 4" :key="i" class="h-16 rounded-xl" />
      </div>
      <div class="grid gap-2">
        <Skeleton v-for="i in 3" :key="i" class="h-12 rounded-lg" />
      </div>
    </div>

    <!-- Vazio: nenhum canal -->
    <div
      v-else-if="sem_canais"
      data-testid="inicio-vazio"
      class="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center"
    >
      <div class="flex size-12 items-center justify-center rounded-full bg-muted">
        <Tv class="size-6 text-muted-foreground" aria-hidden="true" />
      </div>
      <div class="grid gap-1">
        <p class="font-medium">Comece pelo seu primeiro canal</p>
        <p class="max-w-sm text-sm text-muted-foreground">
          Um canal por público. Dentro dele, cada série vira uma playlist no YouTube.
        </p>
      </div>
      <Button data-testid="criar-primeiro-canal" @click="criar_primeiro_canal">
        <Plus aria-hidden="true" />Criar primeiro canal
      </Button>
    </div>

    <template v-else>
      <!-- Canais -->
      <section class="flex flex-col gap-3" aria-labelledby="titulo-canais">
        <div class="flex items-center justify-between gap-3">
          <h2 id="titulo-canais" class="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Canais</h2>
          <RouterLink
            to="/canais"
            data-testid="ver-todos-canais"
            class="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            Ver todos
          </RouterLink>
        </div>

        <div
          v-if="canais.erro"
          role="alert"
          class="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-10 text-center"
        >
          <AlertCircle class="size-6 text-destructive" aria-hidden="true" />
          <p class="text-sm">{{ canais.erro }}</p>
          <Button variant="outline" size="sm" @click="canais.carregar_lista()"><RotateCw aria-hidden="true" />Tentar de novo</Button>
        </div>

        <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <RouterLink
            v-for="canal in canais.lista"
            :key="canal.id"
            :to="`/canais/${canal.id}`"
            data-testid="card-canal-inicio"
            class="group flex items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground shadow-sm transition-colors duration-150 outline-none hover:border-primary/40 hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Avatar class="size-10 rounded-lg ring-1 ring-border">
              <AvatarImage v-if="logo(canal)" :src="logo(canal)!" :alt="`Logo de ${canal.nome}`" class="object-cover" />
              <AvatarFallback
                class="rounded-lg text-sm font-semibold tracking-wide text-white bg-(--cor-canal)"
                :style="{ '--cor-canal': canal.marca.cor_principal }"
              >
                {{ iniciais(canal.nome) }}
              </AvatarFallback>
            </Avatar>
            <div class="grid min-w-0 flex-1 gap-0.5">
              <span class="truncate text-sm font-semibold leading-tight">{{ canal.nome }}</span>
              <span class="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <ListVideo class="size-3.5" aria-hidden="true" />{{ num_series(canal.num_series) }}
              </span>
            </div>
            <ChevronRight
              class="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              aria-hidden="true"
            />
          </RouterLink>
        </div>
      </section>

      <!-- Séries recentes -->
      <section class="flex flex-col gap-3" aria-labelledby="titulo-series">
        <h2 id="titulo-series" class="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Séries recentes</h2>

        <div
          v-if="erro_series"
          role="alert"
          class="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-10 text-center"
        >
          <AlertCircle class="size-6 text-destructive" aria-hidden="true" />
          <p class="text-sm">{{ erro_series }}</p>
          <Button variant="outline" size="sm" @click="carregar_series"><RotateCw aria-hidden="true" />Tentar de novo</Button>
        </div>

        <div
          v-else-if="recentes.length === 0"
          class="flex items-center gap-3 rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground"
        >
          <Clapperboard class="size-5" aria-hidden="true" />
          Nenhuma série ainda. Abra um canal e crie a primeira.
        </div>

        <ul v-else class="divide-y overflow-hidden rounded-xl border bg-card">
          <li v-for="s in recentes" :key="s.id">
            <RouterLink
              :to="`/projetos/${s.id}`"
              data-testid="serie-recente"
              class="group flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-accent/40 focus-visible:bg-accent/40"
            >
              <div class="grid min-w-0 flex-1">
                <span class="truncate text-sm font-medium">{{ s.titulo }}</span>
                <span class="truncate text-xs text-muted-foreground">{{ s.canal_nome ?? 'Sem canal' }}</span>
              </div>
              <span class="text-xs whitespace-nowrap text-muted-foreground">{{ data_relativa(s.atualizado_em) }}</span>
              <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
            </RouterLink>
          </li>
        </ul>
      </section>
    </template>

    <!-- Na fila (vale também sem canais: estudos de referência rodam fora de canal) -->
    <section v-if="carregou" class="flex flex-col gap-3" aria-labelledby="titulo-fila">
      <div class="flex items-center justify-between gap-3">
        <h2 id="titulo-fila" class="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Na fila</h2>
        <RouterLink
          to="/fila"
          data-testid="abrir-fila"
          class="text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          Abrir fila
        </RouterLink>
      </div>

      <p v-if="jobs_fila.length === 0" class="rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">
        Nada na fila
      </p>

      <ul v-else class="divide-y overflow-hidden rounded-xl border bg-card">
        <li v-for="j in jobs_fila" :key="j.id" data-testid="job-inicio" class="flex flex-col gap-2 px-4 py-3">
          <div class="flex items-center gap-3">
            <Loader2 v-if="j.status === 'executando'" class="size-4 animate-spin text-primary" aria-hidden="true" />
            <span v-else class="size-2 rounded-full bg-muted-foreground/50" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ rotulo_job(j.nome) }}</span>
            <span class="text-xs whitespace-nowrap text-muted-foreground">
              {{ j.status === 'executando' ? 'Executando' : 'Na fila' }}
            </span>
            <span v-if="j.status === 'executando'" class="w-10 text-right text-xs tabular-nums">{{ progresso(j) }}%</span>
          </div>
          <div
            v-if="j.status === 'executando'"
            class="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            :aria-valuenow="progresso(j)"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="`Progresso de ${rotulo_job(j.nome)}`"
          >
            <div class="h-full rounded-full bg-primary transition-[width]" :style="{ width: `${progresso(j)}%` }" />
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
