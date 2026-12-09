<!-- estudio-base · 4.2 · D9 · Diálogo "Novo canal": nome, público, idioma e feito para crianças.
     Cria pela store e devolve o canal em `criado`; o erro da API (ex.: 409 nome repetido) fica no diálogo. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LoaderCircle } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import type { Canal, IdiomaCanal } from '../../api'
import { useCanaisStore } from '../../stores/canais'

const aberto = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ criado: [canal: Canal] }>()

const store = useCanaisStore()

const nome = ref('')
const publico = ref('')
const idioma = ref<IdiomaCanal>('pt')
const infantil = ref(false)
const enviando = ref(false)
const erro = ref<string | null>(null)

const pode_criar = computed(() => nome.value.trim().length > 0 && !enviando.value)

// Cada abertura começa com o formulário limpo.
watch(aberto, (v) => {
  if (!v) return
  nome.value = ''
  publico.value = ''
  idioma.value = 'pt'
  infantil.value = false
  erro.value = null
})

async function criar(): Promise<void> {
  if (!pode_criar.value) return
  enviando.value = true
  erro.value = null
  try {
    const canal = await store.criar({
      nome: nome.value.trim(),
      publico: publico.value.trim(),
      idioma: idioma.value,
      feito_para_criancas: infantil.value,
    })
    aberto.value = false
    emit('criado', canal)
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Não foi possível criar o canal.'
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="aberto">
    <DialogContent class="estudio sm:max-w-md">
      <form class="grid gap-5" @submit.prevent="criar">
        <DialogHeader>
          <DialogTitle>Novo canal</DialogTitle>
          <DialogDescription>Um canal por público. Você ajusta cores, fonte e logo depois.</DialogDescription>
        </DialogHeader>

        <div class="grid gap-2">
          <Label for="canal-nome">Nome</Label>
          <Input id="canal-nome" v-model="nome" placeholder="Ex.: Gangoy Kids" autocomplete="off" required />
        </div>

        <div class="grid gap-2">
          <Label for="canal-publico">Público <span class="font-normal text-muted-foreground">(opcional)</span></Label>
          <Textarea
            id="canal-publico"
            v-model="publico"
            rows="2"
            placeholder="Adultos que gostam de histórias bíblicas narradas"
          />
        </div>

        <div class="grid gap-2">
          <Label for="canal-idioma">Idioma</Label>
          <Select :model-value="idioma" @update:model-value="(v) => (idioma = v as IdiomaCanal)">
            <SelectTrigger id="canal-idioma" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent class="estudio">
              <SelectItem value="pt">Português</SelectItem>
              <SelectItem value="en">English</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="flex items-start justify-between gap-4 rounded-lg border bg-muted/40 p-3">
          <div class="grid gap-1">
            <Label for="canal-infantil">Feito para crianças</Label>
            <p class="text-xs leading-relaxed text-muted-foreground">
              O YouTube desliga comentários e notificações nos vídeos marcados assim.
            </p>
          </div>
          <Switch id="canal-infantil" v-model="infantil" class="mt-0.5" />
        </div>

        <p
          v-if="erro"
          role="alert"
          class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {{ erro }}
        </p>

        <DialogFooter>
          <Button type="button" variant="ghost" @click="aberto = false">Cancelar</Button>
          <Button type="submit" :disabled="!pode_criar">
            <LoaderCircle v-if="enviando" class="animate-spin" aria-hidden="true" />
            {{ enviando ? 'Criando…' : 'Criar canal' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
