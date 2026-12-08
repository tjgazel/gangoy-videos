<script setup lang="ts">
// Configuração de voz do projeto (voz-e-montagem-na-tela · D1/D2): modo (narrado / personagens),
// voz do narrador e voz de cada personagem. Quem persiste é o pai, pelas funções recebidas por prop;
// aqui o valor é aplicado de forma otimista e volta ao anterior (rollback) se o salvamento falhar.
import { ref, watch } from 'vue'
import type { Personagem, UsoVoz, Voz } from '../../api'
import SeletorVoz from './seletor_voz.vue'

type ModoVoz = 'narrado' | 'personagens'

const props = defineProps<{
  modo: ModoVoz
  voz_narrador: string | null
  personagens: Personagem[]
  vozes: Voz[]
  uso?: UsoVoz[]
  desabilitado?: boolean
  salvar_modo: (modo: ModoVoz) => Promise<void>
  salvar_voz_narrador: (voz: string) => Promise<void>
  salvar_voz_personagem: (personagem_id: string, voz: string) => Promise<void>
}>()

const modo_local = ref<ModoVoz>(props.modo)
const narrador_local = ref<string | null>(props.voz_narrador)
const vozes_personagens = ref<Record<string, string>>({})
const erro = ref<string | null>(null)

watch(() => props.modo, (v) => { modo_local.value = v })
watch(() => props.voz_narrador, (v) => { narrador_local.value = v })
watch(
  () => props.personagens,
  (lista) => {
    vozes_personagens.value = Object.fromEntries(lista.map((p) => [p.id, p.voz ?? props.vozes[0]?.id ?? '']))
  },
  { immediate: true },
)

function mensagem_de(e: unknown, padrao: string): string {
  return e instanceof Error && e.message ? e.message : padrao
}

async function trocar_modo(v: unknown): Promise<void> {
  const novo = v === 'narrado' || v === 'personagens' ? v : null
  if (!novo || novo === modo_local.value) return
  const anterior = modo_local.value
  modo_local.value = novo
  erro.value = null
  try {
    await props.salvar_modo(novo)
  } catch (e: unknown) {
    modo_local.value = anterior
    erro.value = mensagem_de(e, 'Não foi possível salvar o modo de voz.')
  }
}

async function trocar_voz_narrador(v: unknown): Promise<void> {
  const nova = typeof v === 'string' && v !== '' ? v : null
  if (!nova || nova === narrador_local.value) return
  const anterior = narrador_local.value
  narrador_local.value = nova
  erro.value = null
  try {
    await props.salvar_voz_narrador(nova)
  } catch (e: unknown) {
    narrador_local.value = anterior
    erro.value = mensagem_de(e, 'Não foi possível salvar a voz do narrador.')
  }
}

async function trocar_voz_personagem(p: Personagem, v: unknown): Promise<void> {
  const nova = typeof v === 'string' && v !== '' ? v : null
  if (!nova || nova === vozes_personagens.value[p.id]) return
  const anterior = vozes_personagens.value[p.id]
  vozes_personagens.value = { ...vozes_personagens.value, [p.id]: nova }
  erro.value = null
  try {
    await props.salvar_voz_personagem(p.id, nova)
  } catch (e: unknown) {
    vozes_personagens.value = { ...vozes_personagens.value, [p.id]: anterior ?? '' }
    erro.value = mensagem_de(e, `Não foi possível salvar a voz de ${p.nome}.`)
  }
}
</script>

<template>
  <v-card flat class="mb-4" data-testid="cartao-config">
    <v-card-text class="py-4">
      <div class="text-subtitle-2 mb-1">Modo de voz</div>
      <v-radio-group
        :model-value="modo_local"
        inline
        hide-details
        :disabled="desabilitado"
        data-testid="select-modo"
        @update:model-value="trocar_modo"
      >
        <v-radio label="Narrado" value="narrado" />
        <v-radio label="Personagens" value="personagens" />
      </v-radio-group>

      <!-- O narrador fala nos dois modos: no modo personagens ele conta o que não é diálogo. -->
      <div class="mt-3" style="max-width: 360px">
        <seletor-voz
          :model-value="narrador_local"
          :items="vozes"
          :disabled="desabilitado || vozes.length === 0"
          label="Voz do narrador"
          :dono="{ chave: 'narrador', nome: 'Narrador' }"
          :uso="uso"
          data-testid="select-voz-narrador"
          @update:model-value="trocar_voz_narrador"
        />
      </div>

      <div v-if="modo_local === 'personagens'" class="d-flex flex-column ga-2 mt-2" style="max-width: 360px">
        <seletor-voz
          v-for="(personagem, indice) in personagens"
          :key="personagem.id"
          :model-value="vozes_personagens[personagem.id]"
          :items="vozes"
          :disabled="desabilitado || vozes.length === 0"
          :label="personagem.nome"
          :dono="{ chave: personagem.id, nome: personagem.nome }"
          :uso="uso"
          :genero="personagem.genero"
          :data-testid="`select-voz-p-${indice}`"
          @update:model-value="(v: unknown) => trocar_voz_personagem(personagem, v)"
        />
      </div>

      <div v-if="vozes.length === 0" class="text-caption text-medium-emphasis mt-2" data-testid="notica-sem-motor">
        Nenhuma voz disponível. Instale o Kokoro-TTS no painel Ferramentas e volte para ver as opções.
      </div>

      <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mt-3" data-testid="erro-config">
        {{ erro }}
      </v-alert>
    </v-card-text>
  </v-card>
</template>
