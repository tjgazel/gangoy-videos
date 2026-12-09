<!-- estudio-base · 4.2 · D9 · Card de um canal na tela Canais: logo (ou iniciais na cor principal), nome,
     idioma, nº de séries e selo infantil. O card inteiro é um link para /canais/<id>. -->
<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronRight, Languages, ListVideo } from '@lucide/vue'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { url_logo, type CanalNaLista } from '../../api'

const props = defineProps<{ canal: CanalNaLista }>()

const NOMES_IDIOMA: Record<string, string> = { pt: 'Português', en: 'English' }

const iniciais = computed(() => {
  const palavras = props.canal.nome.trim().split(/\s+/).filter(Boolean)
  const letras = palavras.length > 1 ? [palavras[0][0], palavras[palavras.length - 1][0]] : [palavras[0]?.slice(0, 2) ?? '?']
  return letras.join('').toUpperCase()
})

const idioma = computed(() => NOMES_IDIOMA[props.canal.idioma] ?? props.canal.idioma)
const series = computed(() => (props.canal.num_series === 1 ? '1 série' : `${props.canal.num_series} séries`))
const logo = computed(() => (props.canal.marca.logo ? url_logo(props.canal.id, props.canal.atualizado_em) : null))
</script>

<template>
  <RouterLink
    :to="`/canais/${canal.id}`"
    data-testid="card-canal"
    class="group relative flex flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-sm transition-colors duration-150 outline-none hover:border-primary/40 hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
  >
    <div class="flex items-start justify-between gap-3">
      <Avatar class="size-14 rounded-lg ring-1 ring-border">
        <AvatarImage v-if="logo" :src="logo" :alt="`Logo de ${canal.nome}`" class="object-cover" />
        <AvatarFallback
          class="rounded-lg text-lg font-semibold tracking-wide text-white bg-(--cor-canal)"
          :style="{ '--cor-canal': canal.marca.cor_principal }"
        >
          {{ iniciais }}
        </AvatarFallback>
      </Avatar>
      <ChevronRight
        class="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        aria-hidden="true"
      />
    </div>

    <div class="flex min-w-0 flex-col gap-1.5">
      <h3 class="truncate text-base font-semibold leading-tight">{{ canal.nome }}</h3>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span class="inline-flex items-center gap-1"><Languages class="size-3.5" aria-hidden="true" />{{ idioma }}</span>
        <span class="inline-flex items-center gap-1"><ListVideo class="size-3.5" aria-hidden="true" />{{ series }}</span>
      </div>
    </div>

    <Badge v-if="canal.feito_para_criancas" variant="secondary" class="mt-auto">Feito para crianças</Badge>
  </RouterLink>
</template>
