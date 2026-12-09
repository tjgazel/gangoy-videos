<!-- estudio-base · 4.4 · D9 · Card de uma série na aba Séries do canal: título, modelo, data de atualização
     relativa e a barra com os 6 pontos de etapa (cor + ícone + texto acessível do estado). O card inteiro é um
     link para /projetos/<id>. Lógica dos pontos vinda de `componentes/base/barra_etapas.vue` (ORDEM_ETAPAS e os
     textos de `STATUS_UI`), com a parte visual reescrita em Tailwind e ícones Lucide. -->
<script setup lang="ts">
import { computed, type Component } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronRight, Circle, CircleAlert, CircleCheck, CircleDashed, Clock, Cpu, Lock } from '@lucide/vue'
import { ORDEM_ETAPAS, type Etapa, type EstadoEtapa, type IdEtapa } from '@compartilhado/contratos'
import { cn } from '@/lib/utils'
import type { Projeto } from '../../api'
import { STATUS_UI } from '../../rotulos'

const props = defineProps<{ serie: Projeto; etapas?: Etapa[] }>()

const NOMES: Record<IdEtapa, string> = {
  roteiro: 'Roteiro',
  personagens: 'Personagens',
  cenas: 'Cenas',
  voz: 'Voz',
  render: 'Render',
  montagem: 'Montagem',
}

// Cor (fundo do ponto e do segmento) e ícone por estado; o texto vem do mapa único de `rotulos.ts`.
const VISUAL: Record<EstadoEtapa, { classe: string; icone: Component }> = {
  pronta: { classe: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', icone: CircleCheck },
  andamento: { classe: 'bg-sky-500/15 text-sky-600 dark:text-sky-400', icone: Clock },
  pendente: { classe: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', icone: Circle },
  bloqueada: { classe: 'bg-muted text-muted-foreground', icone: Lock },
  erro: { classe: 'bg-destructive/15 text-destructive', icone: CircleAlert },
}

const pontos = computed(() =>
  ORDEM_ETAPAS.map((id) => {
    const etapa = props.etapas?.find((e) => e.id === id)
    const texto = etapa ? (STATUS_UI[etapa.estado]?.texto ?? etapa.estado).toLowerCase() : 'sem informação'
    const visual = etapa ? VISUAL[etapa.estado] : undefined
    return {
      id,
      rotulo: `${NOMES[id]}: ${texto}`,
      classe: visual?.classe ?? 'bg-muted text-muted-foreground opacity-50',
      icone: visual?.icone ?? CircleDashed,
    }
  }),
)

const relativo = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
const UNIDADES: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000_000],
  ['month', 2_592_000_000],
  ['week', 604_800_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
]
const data_relativa = computed(() => {
  const diff = props.serie.atualizado_em - Date.now()
  for (const [unidade, tamanho] of UNIDADES) {
    if (Math.abs(diff) >= tamanho) return relativo.format(Math.round(diff / tamanho), unidade)
  }
  return 'agora há pouco'
})
const data_completa = computed(() => new Date(props.serie.atualizado_em).toLocaleString('pt-BR'))
</script>

<template>
  <RouterLink
    :to="`/projetos/${serie.id}`"
    :aria-label="`Abrir a série ${serie.titulo}`"
    data-testid="card-serie"
    class="group flex flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-sm transition-colors duration-150 outline-none hover:border-primary/40 hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
  >
    <div class="flex items-start justify-between gap-3">
      <h3 class="line-clamp-2 min-w-0 text-base leading-snug font-semibold" :title="serie.titulo">{{ serie.titulo }}</h3>
      <ChevronRight
        class="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        aria-hidden="true"
      />
    </div>

    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span class="inline-flex min-w-0 items-center gap-1">
        <Cpu class="size-3.5 shrink-0" aria-hidden="true" /><span class="truncate">{{ serie.modelo }}</span>
      </span>
      <time :datetime="new Date(serie.atualizado_em).toISOString()" :title="data_completa">
        Atualizada {{ data_relativa }}
      </time>
    </div>

    <div role="group" aria-label="Etapas da série" data-testid="barra-etapas" class="mt-auto flex items-center gap-1">
      <span
        v-for="p in pontos"
        :key="p.id"
        role="img"
        :aria-label="p.rotulo"
        :title="p.rotulo"
        data-testid="ponto-etapa"
        :class="cn('flex h-6 flex-1 items-center justify-center rounded-md', p.classe)"
      >
        <component :is="p.icone" class="size-3.5" aria-hidden="true" />
      </span>
    </div>
  </RouterLink>
</template>
