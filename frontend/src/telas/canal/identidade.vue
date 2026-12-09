<!-- estudio-base · 4.3 · D6/D9 · Aba Identidade do canal: nome, público, idioma, feito para crianças, cores,
     fonte dos títulos e logo, com prévia ao vivo de um cabeçalho de canal sobre fundo escuro.
     "Salvar" só habilita com mudança e grava pela store; o logo é enviado na hora (PUT /logo). -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, ImageUp, LoaderCircle } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { familia_fonte } from '@/lib/fontes'
import { FONTES_TITULOS, type FonteTitulos } from '@compartilhado/contratos/canal'
import { url_logo, type CanalDetalhado, type IdiomaCanal } from '../../api'
import { useCanaisStore } from '../../stores/canais'

const props = defineProps<{ canal: CanalDetalhado }>()
const store = useCanaisStore()

const HEX = /^#[0-9a-f]{6}$/i
const TIPOS_LOGO = 'image/png,image/jpeg,image/webp'

// Formulário (o layout recria o componente ao trocar de canal, via :key).
const nome = ref(props.canal.nome)
const publico = ref(props.canal.publico)
const idioma = ref<IdiomaCanal>(props.canal.idioma)
const infantil = ref(props.canal.feito_para_criancas)
const cor_principal = ref(props.canal.marca.cor_principal.toUpperCase())
const cor_destaque = ref(props.canal.marca.cor_destaque.toUpperCase())
const fonte = ref<FonteTitulos>(props.canal.marca.fonte_titulos)

// Campo hex digitável: só aplica a cor quando o texto forma um #RRGGBB válido.
const texto_principal = ref(cor_principal.value)
const texto_destaque = ref(cor_destaque.value)
watch(cor_principal, (v) => (texto_principal.value = v))
watch(cor_destaque, (v) => (texto_destaque.value = v))

function definir_cor(qual: 'principal' | 'destaque', valor: string | number): void {
  const v = String(valor).trim()
  if (qual === 'principal') texto_principal.value = v
  else texto_destaque.value = v
  if (!HEX.test(v)) return
  if (qual === 'principal') cor_principal.value = v.toUpperCase()
  else cor_destaque.value = v.toUpperCase()
}

function lido(e: Event): string {
  return (e.target as HTMLInputElement).value
}

const salvando = ref(false)
const erro = ref<string | null>(null)
const salvo = ref(false)

const mudou = computed(() => {
  const c = props.canal
  return (
    nome.value.trim() !== c.nome ||
    publico.value.trim() !== c.publico ||
    idioma.value !== c.idioma ||
    infantil.value !== c.feito_para_criancas ||
    cor_principal.value !== c.marca.cor_principal.toUpperCase() ||
    cor_destaque.value !== c.marca.cor_destaque.toUpperCase() ||
    fonte.value !== c.marca.fonte_titulos
  )
})
const pode_salvar = computed(() => mudou.value && nome.value.trim().length > 0 && !salvando.value)

// A mensagem de sucesso some na próxima edição.
watch([nome, publico, idioma, infantil, cor_principal, cor_destaque, fonte], () => (salvo.value = false))

async function salvar(): Promise<void> {
  if (!pode_salvar.value) return
  salvando.value = true
  erro.value = null
  try {
    await store.salvar(props.canal.id, {
      nome: nome.value.trim(),
      publico: publico.value.trim(),
      idioma: idioma.value,
      feito_para_criancas: infantil.value,
      marca: { cor_principal: cor_principal.value, cor_destaque: cor_destaque.value, fonte_titulos: fonte.value },
    })
    nome.value = nome.value.trim()
    publico.value = publico.value.trim()
    salvo.value = true
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Não foi possível salvar a identidade.'
  } finally {
    salvando.value = false
  }
}

// Logo: enviado assim que escolhido.
const input_logo = ref<HTMLInputElement | null>(null)
const enviando_logo = ref(false)
const erro_logo = ref<string | null>(null)
const logo = computed(() => (props.canal.marca.logo ? url_logo(props.canal.id, props.canal.atualizado_em) : null))

async function logo_escolhido(e: Event): Promise<void> {
  const alvo = e.target as HTMLInputElement
  const arquivo = alvo.files?.[0]
  if (!arquivo) return
  enviando_logo.value = true
  erro_logo.value = null
  try {
    await store.trocar_logo(props.canal.id, arquivo)
  } catch (err) {
    erro_logo.value = err instanceof Error ? err.message : 'Não foi possível enviar o logo.'
  } finally {
    enviando_logo.value = false
    alvo.value = ''
  }
}

const iniciais = computed(() => {
  const palavras = nome.value.trim().split(/\s+/).filter(Boolean)
  const letras = palavras.length > 1 ? [palavras[0][0], palavras[palavras.length - 1][0]] : [palavras[0]?.slice(0, 2) ?? '?']
  return letras.join('').toUpperCase()
})
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]" data-testid="aba-identidade">
    <form class="flex flex-col gap-6 rounded-xl border bg-card p-6" @submit.prevent="salvar">
      <div class="grid gap-5 sm:grid-cols-2">
        <div class="grid gap-2 sm:col-span-2">
          <Label for="identidade-nome">Nome</Label>
          <Input id="identidade-nome" v-model="nome" autocomplete="off" required />
        </div>

        <div class="grid gap-2 sm:col-span-2">
          <Label for="identidade-publico">Público</Label>
          <Textarea id="identidade-publico" v-model="publico" rows="2" placeholder="Para quem são os vídeos do canal" />
        </div>

        <div class="grid gap-2">
          <Label for="identidade-idioma">Idioma</Label>
          <Select :model-value="idioma" @update:model-value="(v) => (idioma = v as IdiomaCanal)">
            <SelectTrigger id="identidade-idioma" class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent class="estudio">
              <SelectItem value="pt">Português</SelectItem>
              <SelectItem value="en">English</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="flex items-center justify-between gap-4 self-end rounded-lg border bg-muted/40 px-3 py-2">
          <Label for="identidade-infantil">Feito para crianças</Label>
          <Switch id="identidade-infantil" v-model="infantil" />
        </div>
      </div>

      <div class="h-px bg-border" />

      <div class="grid gap-5 sm:grid-cols-2">
        <div class="grid gap-2">
          <Label for="identidade-cor-principal">Cor principal</Label>
          <div class="flex items-center gap-2">
            <input
              id="identidade-cor-principal"
              type="color"
              :value="cor_principal.toLowerCase()"
              class="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
              @input="definir_cor('principal', lido($event))"
            />
            <Input
              aria-label="Cor principal em hex"
              :model-value="texto_principal"
              maxlength="7"
              class="font-mono uppercase"
              @update:model-value="(v) => definir_cor('principal', v)"
              @blur="texto_principal = cor_principal"
            />
          </div>
        </div>

        <div class="grid gap-2">
          <Label for="identidade-cor-destaque">Cor de destaque</Label>
          <div class="flex items-center gap-2">
            <input
              id="identidade-cor-destaque"
              type="color"
              :value="cor_destaque.toLowerCase()"
              class="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
              @input="definir_cor('destaque', lido($event))"
            />
            <Input
              aria-label="Cor de destaque em hex"
              :model-value="texto_destaque"
              maxlength="7"
              class="font-mono uppercase"
              @update:model-value="(v) => definir_cor('destaque', v)"
              @blur="texto_destaque = cor_destaque"
            />
          </div>
        </div>

        <div class="grid gap-2">
          <Label for="identidade-fonte">Fonte dos títulos</Label>
          <Select :model-value="fonte" @update:model-value="(v) => (fonte = v as FonteTitulos)">
            <SelectTrigger id="identidade-fonte" class="w-full" :style="{ fontFamily: familia_fonte(fonte) }">
              <SelectValue />
            </SelectTrigger>
            <SelectContent class="estudio">
              <SelectItem v-for="f in FONTES_TITULOS" :key="f" :value="f" :style="{ fontFamily: familia_fonte(f) }">
                {{ f }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="grid gap-2">
          <Label>Logo</Label>
          <div class="flex items-center gap-3">
            <div class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md ring-1 ring-border">
              <img v-if="logo" data-testid="previa-logo" :src="logo" alt="Logo atual" class="size-full object-cover" />
              <span
                v-else
                class="flex size-full items-center justify-center text-xs font-semibold text-white"
                :style="{ backgroundColor: cor_principal }"
              >
                {{ iniciais }}
              </span>
            </div>
            <Button type="button" variant="outline" :disabled="enviando_logo" @click="input_logo?.click()">
              <LoaderCircle v-if="enviando_logo" class="animate-spin" aria-hidden="true" />
              <ImageUp v-else aria-hidden="true" />
              Enviar logo
            </Button>
            <input ref="input_logo" type="file" :accept="TIPOS_LOGO" class="sr-only" tabindex="-1" @change="logo_escolhido" />
          </div>
          <p class="text-xs text-muted-foreground">PNG, JPEG ou WebP, até 2 MB.</p>
          <p v-if="erro_logo" data-testid="erro-logo" role="alert" class="text-xs text-destructive">{{ erro_logo }}</p>
        </div>
      </div>

      <p
        v-if="erro"
        role="alert"
        class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
      >
        {{ erro }}
      </p>

      <div class="flex items-center justify-end gap-3">
        <span v-if="salvo" role="status" class="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Check class="size-3.5" aria-hidden="true" />Identidade salva
        </span>
        <Button type="submit" :disabled="!pode_salvar">
          <LoaderCircle v-if="salvando" class="animate-spin" aria-hidden="true" />
          {{ salvando ? 'Salvando…' : 'Salvar' }}
        </Button>
      </div>
    </form>

    <!-- Prévia ao vivo: cabeçalho de canal sobre fundo escuro, com a fonte e as cores escolhidas. -->
    <aside class="flex flex-col gap-2 lg:sticky lg:top-6 lg:self-start">
      <span class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Prévia</span>
      <div class="overflow-hidden rounded-xl border border-white/10 bg-[#0b0b0f] text-white shadow-lg">
        <div
          data-testid="previa-faixa"
          class="h-24 w-full"
          :style="{ background: `linear-gradient(135deg, ${cor_principal}, ${cor_destaque})` }"
        />
        <div class="flex items-end gap-4 px-5 pb-5">
          <div class="-mt-8 flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full ring-4 ring-[#0b0b0f]">
            <img v-if="logo" :src="logo" alt="" class="size-full object-cover" />
            <span
              v-else
              class="flex size-full items-center justify-center text-lg font-semibold"
              :style="{ backgroundColor: cor_principal }"
            >
              {{ iniciais }}
            </span>
          </div>
          <div class="min-w-0 flex-1 pt-3">
            <p
              data-testid="previa-nome"
              class="truncate text-2xl leading-tight"
              :style="{ fontFamily: familia_fonte(fonte), color: '#ffffff' }"
            >
              {{ nome.trim() || 'Nome do canal' }}
            </p>
            <p class="truncate text-xs" :style="{ color: cor_destaque }">
              {{ idioma === 'en' ? 'English' : 'Português' }}<template v-if="infantil"> · Feito para crianças</template>
            </p>
          </div>
        </div>
        <div class="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3">
          <span class="truncate text-xs text-white/60">{{ publico.trim() || 'Público do canal' }}</span>
          <span
            class="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-white"
            :style="{ backgroundColor: cor_principal }"
          >
            Inscrever-se
          </span>
        </div>
      </div>
    </aside>
  </div>
</template>
