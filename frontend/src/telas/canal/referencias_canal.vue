<!-- estudio-base · 4.6 · D9 · Aba Referências do canal: lista das referências estudadas que inspiram o formato
     do canal e o Dialog "Escolher na biblioteca" (checkbox por referência, já vinculadas marcadas). "Salvar"
     chama `store.vincular(id, ids)`, que troca o vínculo inteiro (PUT /api/canais/:id/referencias). -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { AlertCircle, ArrowUpRight, Compass, Library, Loader2 } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { listar_referencias, type CanalDetalhado, type Referencia } from '../../api'
import { useCanaisStore } from '../../stores/canais'

const props = defineProps<{ canal: CanalDetalhado }>()
const store = useCanaisStore()

const ESTADOS: Record<string, string> = {
  listando: 'Listando',
  pronta: 'Pronta',
  estudando: 'Estudando',
  estudada: 'Estudada',
  erro: 'Erro',
}
const NOMES_IDIOMA: Record<string, string> = { pt: 'Português', en: 'English' }
const idioma = (i: string | null): string => (i ? (NOMES_IDIOMA[i] ?? i) : 'Idioma ?')

const vinculadas = computed(() => props.canal.referencias)

const aberto = ref(false)
const biblioteca = ref<Referencia[]>([])
const carregando = ref(false)
const salvando = ref(false)
const erro = ref<string | null>(null)
const marcadas = ref<Set<string>>(new Set())

async function abrir_biblioteca(): Promise<void> {
  aberto.value = true
  erro.value = null
  marcadas.value = new Set(vinculadas.value.map((r) => r.id))
  carregando.value = true
  try {
    biblioteca.value = await listar_referencias()
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao carregar as referências.'
  } finally {
    carregando.value = false
  }
}

function alternar(id: string, marcada: boolean): void {
  const novo = new Set(marcadas.value)
  if (marcada) novo.add(id)
  else novo.delete(id)
  marcadas.value = novo
}

async function salvar(): Promise<void> {
  salvando.value = true
  erro.value = null
  try {
    await store.vincular(props.canal.id, [...marcadas.value])
    aberto.value = false
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Erro ao vincular as referências.'
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <div data-testid="aba-referencias" class="flex flex-col gap-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="grid gap-1">
        <h2 class="text-lg font-semibold">Referências do canal</h2>
        <p class="max-w-2xl text-sm text-muted-foreground">
          Canais e vídeos estudados que inspiram o formato deste canal: ritmo, estrutura, tom e visual.
        </p>
      </div>
      <Button v-if="vinculadas.length" variant="outline" @click="abrir_biblioteca">
        <Library aria-hidden="true" />Escolher na biblioteca
      </Button>
    </div>

    <!-- Vazio -->
    <div
      v-if="!vinculadas.length"
      class="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-14 text-center"
    >
      <Library class="size-8 text-muted-foreground" aria-hidden="true" />
      <p class="font-semibold">Nenhuma referência vinculada</p>
      <p class="max-w-md text-sm text-muted-foreground">
        Vincule referências estudadas para inspirar o formato do canal. Elas mostram o que funciona nos
        canais que você admira.
      </p>
      <Button @click="abrir_biblioteca"><Library aria-hidden="true" />Escolher na biblioteca</Button>
    </div>

    <!-- Lista das vinculadas -->
    <ul v-else class="grid gap-2" aria-label="Referências vinculadas">
      <li
        v-for="r in vinculadas"
        :key="r.id"
        :data-testid="`vinculada-${r.id}`"
        class="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 text-card-foreground"
      >
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="truncate font-medium">{{ r.nome }}</span>
          <span class="text-sm text-muted-foreground">{{ idioma(r.idioma) }}</span>
        </div>
        <Badge :variant="r.estado === 'erro' ? 'destructive' : 'secondary'">{{ ESTADOS[r.estado] ?? r.estado }}</Badge>
        <RouterLink
          to="/descobrir"
          :aria-label="`Abrir ${r.nome} em Descobrir`"
          :class="cn(buttonVariants({ variant: 'ghost', size: 'sm' }))"
        >
          Ver em Descobrir<ArrowUpRight aria-hidden="true" />
        </RouterLink>
      </li>
    </ul>

    <Dialog v-model:open="aberto">
      <DialogContent class="estudio sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Escolher na biblioteca</DialogTitle>
          <DialogDescription>Marque as referências estudadas que inspiram este canal.</DialogDescription>
        </DialogHeader>

        <div v-if="carregando" class="flex items-center gap-2 py-6 text-sm text-muted-foreground" aria-busy="true">
          <Loader2 class="size-4 animate-spin" aria-hidden="true" />Carregando referências…
        </div>
        <div v-else-if="!biblioteca.length && !erro" class="flex flex-col items-center gap-3 py-6 text-center">
          <Compass class="size-7 text-muted-foreground" aria-hidden="true" />
          <p class="text-sm text-muted-foreground">A biblioteca ainda está vazia. Estude um canal ou vídeo primeiro.</p>
          <RouterLink to="/descobrir" :class="cn(buttonVariants({ variant: 'outline', size: 'sm' }))">
            Ir para Descobrir
          </RouterLink>
        </div>
        <ul v-else class="grid max-h-80 gap-1 overflow-y-auto" aria-label="Referências da biblioteca">
          <li v-for="r in biblioteca" :key="r.id">
            <label
              class="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-muted"
            >
              <input
                type="checkbox"
                :data-testid="`escolher-${r.id}`"
                class="size-4 shrink-0 cursor-pointer rounded accent-primary"
                :checked="marcadas.has(r.id)"
                @change="alternar(r.id, ($event.target as HTMLInputElement).checked)"
              />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate text-sm font-medium">{{ r.nome }}</span>
                <span class="text-xs text-muted-foreground">{{ idioma(r.idioma) }}</span>
              </span>
              <Badge :variant="r.estado === 'erro' ? 'destructive' : 'secondary'">
                {{ ESTADOS[r.estado] ?? r.estado }}
              </Badge>
            </label>
          </li>
        </ul>

        <p v-if="erro" role="alert" class="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle class="size-4" aria-hidden="true" />{{ erro }}
        </p>

        <DialogFooter>
          <Button variant="outline" @click="aberto = false">Cancelar</Button>
          <Button :disabled="salvando || carregando" @click="salvar">
            <Loader2 v-if="salvando" class="animate-spin" aria-hidden="true" />Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
