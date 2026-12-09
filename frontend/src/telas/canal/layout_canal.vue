<!-- estudio-base · 4.3 · D6/D9 · Layout do canal: carrega o canal pela store, mostra o cabeçalho com a marca
     (faixa nas cores, logo ou iniciais, nome na fonte dos títulos, idioma e selo infantil) e as abas na URL
     (/canais/<id>/<aba>); a aba Referências é a da tarefa 4.6. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { AlertCircle, ArrowLeft, Languages, RotateCw } from '@lucide/vue'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { familia_fonte } from '@/lib/fontes'
import { url_logo } from '../../api'
import { useCanaisStore } from '../../stores/canais'
import VisaoGeral from './visao_geral.vue'
import Identidade from './identidade.vue'
import Series from './series.vue'
import ReferenciasCanal from './referencias_canal.vue'

// Mesma lista de `ABAS_CANAL` do router (não importamos de lá para não criar import circular).
const ABAS = [
  { valor: 'visao-geral', rotulo: 'Visão geral' },
  { valor: 'series', rotulo: 'Séries' },
  { valor: 'identidade', rotulo: 'Identidade' },
  { valor: 'referencias', rotulo: 'Referências' },
] as const

const NOMES_IDIOMA: Record<string, string> = { pt: 'Português', en: 'English' }

const route = useRoute()
const store = useCanaisStore()

const id = computed(() => String(route.params.id ?? ''))
const aba = computed(() => String(route.params.aba ?? 'visao-geral'))
const carregado_id = ref<string | null>(null)

// Só vale o canal da store se for o desta rota (evita mostrar o anterior ao trocar de canal).
const canal = computed(() => (store.atual?.id === id.value ? store.atual : null))
const carregando = computed(() => carregado_id.value !== id.value || (store.carregando && !canal.value))

async function carregar(): Promise<void> {
  const alvo = id.value
  carregado_id.value = null
  await store.abrir(alvo)
  carregado_id.value = alvo
}

watch(id, () => void carregar(), { immediate: true })

const iniciais = computed(() => {
  const palavras = (canal.value?.nome ?? '').trim().split(/\s+/).filter(Boolean)
  const letras = palavras.length > 1 ? [palavras[0][0], palavras[palavras.length - 1][0]] : [palavras[0]?.slice(0, 2) ?? '?']
  return letras.join('').toUpperCase()
})
const logo = computed(() => (canal.value?.marca.logo ? url_logo(canal.value.id, canal.value.atualizado_em) : null))
const idioma = computed(() => (canal.value ? (NOMES_IDIOMA[canal.value.idioma] ?? canal.value.idioma) : ''))
const estilo_faixa = computed(() =>
  canal.value
    ? { background: `linear-gradient(90deg, ${canal.value.marca.cor_principal}, ${canal.value.marca.cor_destaque})` }
    : {},
)
</script>

<template>
  <div class="estudio mx-auto flex w-full max-w-7xl flex-col gap-6 p-6 md:p-8" data-testid="tela-canal">
    <!-- Carregando -->
    <div v-if="carregando" class="flex flex-col gap-6" aria-busy="true">
      <div class="overflow-hidden rounded-xl border bg-card">
        <Skeleton class="h-1.5 w-full rounded-none" />
        <div class="flex items-center gap-5 p-6">
          <Skeleton class="size-20 rounded-xl" />
          <div class="grid flex-1 gap-2">
            <Skeleton class="h-7 w-1/3" />
            <Skeleton class="h-4 w-1/5" />
          </div>
        </div>
      </div>
      <Skeleton class="h-9 w-96 max-w-full" />
      <Skeleton class="h-48 w-full rounded-xl" />
    </div>

    <!-- Erro / não encontrado -->
    <div
      v-else-if="!canal"
      role="alert"
      class="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center"
    >
      <AlertCircle class="size-8 text-muted-foreground" aria-hidden="true" />
      <p class="text-lg font-semibold">Canal não encontrado</p>
      <p v-if="store.erro" class="max-w-sm text-sm text-muted-foreground">{{ store.erro }}</p>
      <div class="flex flex-wrap justify-center gap-2">
        <RouterLink to="/canais" :class="cn(buttonVariants({ variant: 'default' }))">
          <ArrowLeft aria-hidden="true" />Voltar para Canais
        </RouterLink>
        <Button variant="outline" @click="carregar"><RotateCw aria-hidden="true" />Tentar de novo</Button>
      </div>
    </div>

    <template v-else>
      <!-- Cabeçalho com a marca do canal -->
      <header data-testid="cabecalho-canal" class="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
        <div data-testid="faixa-canal" class="h-1.5 w-full" :style="estilo_faixa" />
        <div class="flex flex-wrap items-center gap-5 p-6">
          <Avatar class="size-20 rounded-xl ring-1 ring-border">
            <AvatarImage v-if="logo" :src="logo" :alt="`Logo de ${canal.nome}`" class="object-cover" />
            <AvatarFallback
              class="rounded-xl text-2xl font-semibold tracking-wide text-white bg-(--cor-canal)"
              :style="{ '--cor-canal': canal.marca.cor_principal }"
            >
              {{ iniciais }}
            </AvatarFallback>
          </Avatar>
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <h1
              data-testid="nome-canal"
              class="truncate text-3xl leading-tight tracking-tight"
              :style="{ fontFamily: familia_fonte(canal.marca.fonte_titulos) }"
            >
              {{ canal.nome }}
            </h1>
            <div class="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span class="inline-flex items-center gap-1.5"><Languages class="size-4" aria-hidden="true" />{{ idioma }}</span>
              <Badge v-if="canal.feito_para_criancas" variant="secondary">Feito para crianças</Badge>
            </div>
          </div>
        </div>
      </header>

      <!-- Abas na URL -->
      <nav role="tablist" aria-label="Seções do canal" class="flex gap-1 overflow-x-auto overflow-y-hidden border-b">
        <RouterLink
          v-for="a in ABAS"
          :key="a.valor"
          :to="`/canais/${canal.id}/${a.valor}`"
          role="tab"
          :aria-selected="aba === a.valor ? 'true' : 'false'"
          :class="
            cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              aba === a.valor
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )
          "
        >
          {{ a.rotulo }}
        </RouterLink>
      </nav>

      <section role="tabpanel" :aria-label="ABAS.find((a) => a.valor === aba)?.rotulo">
        <VisaoGeral v-if="aba === 'visao-geral'" :canal="canal" />
        <Series v-else-if="aba === 'series'" :canal_id="canal.id" />
        <Identidade v-else-if="aba === 'identidade'" :key="canal.id" :canal="canal" />
        <ReferenciasCanal v-else :key="canal.id" :canal="canal" />
      </section>
    </template>
  </div>
</template>
