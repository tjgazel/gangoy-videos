<script setup lang="ts">
// Configuração de voz do projeto (voz-e-montagem-na-tela · D1/D2): modo (narrado / personagens),
// voz do narrador e voz de cada personagem. Quem persiste é o pai, pelas funções recebidas por prop;
// aqui o valor é aplicado de forma otimista e volta ao anterior (rollback) se o salvamento falhar.
import { ref, watch } from 'vue'
import type { FaixaEtaria, Personagem, UsoVoz, Voz } from '../../api'
import SeletorVoz from './seletor_voz.vue'
import TesteCegoVoz from './teste_cego_voz.vue'
import CriarVoz from './criar_voz.vue'
import { mesma_voz } from './ordem_vozes'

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

// vozes-gratis · 4.2 · Voz criada no diálogo "Criar voz": o pai recarrega o catálogo do seletor.
const emit = defineEmits<{ (e: 'vozes-alteradas'): void }>()
const criando_voz = ref(false)

const modo_local = ref<ModoVoz>(props.modo)
const narrador_local = ref<string | null>(props.voz_narrador)
const vozes_personagens = ref<Record<string, string>>({})
// Última voz gravada de cada personagem (null = nenhuma); a exibida pode ser só o padrão da lista.
const vozes_salvas = ref<Record<string, string | null>>({})
const erro = ref<string | null>(null)

watch(() => props.modo, (v) => { modo_local.value = v })
watch(() => props.voz_narrador, (v) => { narrador_local.value = v })
watch(
  () => props.personagens,
  (lista) => {
    vozes_personagens.value = Object.fromEntries(lista.map((p) => [p.id, p.voz ?? props.vozes[0]?.id ?? '']))
    vozes_salvas.value = Object.fromEntries(lista.map((p) => [p.id, p.voz ?? null]))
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
  // Compara com a última voz SALVA, não com a exibida: sem voz salva, a lista mostra a primeira
  // voz só como padrão, e escolher essa mesma voz (no seletor ou no teste cego) precisa gravá-la.
  const salva = vozes_salvas.value[p.id]
  if (!nova || (salva && mesma_voz(salva, nova))) return
  const anterior = vozes_personagens.value[p.id]
  vozes_personagens.value = { ...vozes_personagens.value, [p.id]: nova }
  erro.value = null
  try {
    await props.salvar_voz_personagem(p.id, nova)
    vozes_salvas.value = { ...vozes_salvas.value, [p.id]: nova }
  } catch (e: unknown) {
    vozes_personagens.value = { ...vozes_personagens.value, [p.id]: anterior ?? '' }
    erro.value = mensagem_de(e, `Não foi possível salvar a voz de ${p.nome}.`)
  }
}

// voz-provedores · 2.4 · Teste cego (D5): abre o modal para o narrador ou um personagem; a escolha
// passa pelo mesmo salvamento do seletor (rota existente, com rollback em erro).
interface TesteAberto {
  papel: 'narrador' | 'personagem'
  nome: string
  genero: 'feminino' | 'masculino' | null
  faixa: FaixaEtaria
  salvar: (voz: string) => Promise<void>
}
const teste = ref<TesteAberto | null>(null)

function testar_narrador(): void {
  teste.value = { papel: 'narrador', nome: 'Narrador', genero: null, faixa: 'adulto', salvar: trocar_voz_narrador }
}

function testar_personagem(p: Personagem): void {
  teste.value = {
    papel: 'personagem',
    nome: p.nome,
    genero: p.genero ?? null,
    faixa: p.faixa_etaria ?? 'adulto',
    salvar: (v) => trocar_voz_personagem(p, v),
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
      <div class="d-flex align-center ga-2 mt-3" style="max-width: 520px">
        <seletor-voz
          :model-value="narrador_local"
          :items="vozes"
          :disabled="desabilitado || vozes.length === 0"
          label="Voz do narrador"
          :dono="{ chave: 'narrador', nome: 'Narrador' }"
          :uso="uso"
          style="max-width: 360px; flex: 1"
          data-testid="select-voz-narrador"
          @update:model-value="trocar_voz_narrador"
        />
        <v-btn
          variant="text"
          size="small"
          :disabled="desabilitado"
          data-testid="btn-testar-vozes-narrador"
          @click="testar_narrador"
        >
          Testar vozes
        </v-btn>
      </div>

      <div v-if="modo_local === 'personagens'" class="d-flex flex-column ga-2 mt-2" style="max-width: 520px">
        <div v-for="(personagem, indice) in personagens" :key="personagem.id" class="d-flex align-center ga-2">
          <seletor-voz
            :model-value="vozes_personagens[personagem.id]"
            :items="vozes"
            :disabled="desabilitado || vozes.length === 0"
            :label="personagem.nome"
            :dono="{ chave: personagem.id, nome: personagem.nome }"
            :uso="uso"
            :genero="personagem.genero"
            style="max-width: 360px; flex: 1"
            :data-testid="`select-voz-p-${indice}`"
            @update:model-value="(v: unknown) => trocar_voz_personagem(personagem, v)"
          />
          <v-btn
            variant="text"
            size="small"
            :disabled="desabilitado"
            :data-testid="`btn-testar-vozes-p-${indice}`"
            @click="testar_personagem(personagem)"
          >
            Testar vozes
          </v-btn>
        </div>
      </div>

      <div class="mt-3">
        <v-btn variant="tonal" size="small" :disabled="desabilitado" data-testid="btn-criar-voz" @click="criando_voz = true">
          Criar voz
        </v-btn>
      </div>

      <criar-voz v-if="criando_voz" @salva="emit('vozes-alteradas')" @fechar="criando_voz = false" />

      <teste-cego-voz
        v-if="teste"
        :papel="teste.papel"
        :nome="teste.nome"
        :genero="teste.genero"
        :faixa="teste.faixa"
        :salvar_voz="teste.salvar"
        @fechar="teste = null"
      />

      <div v-if="vozes.length === 0" class="text-caption text-medium-emphasis mt-2" data-testid="notica-sem-motor">
        Nenhuma voz disponível. Instale o Kokoro-TTS no painel Ferramentas e volte para ver as opções.
      </div>

      <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mt-3" data-testid="erro-config">
        {{ erro }}
      </v-alert>
    </v-card-text>
  </v-card>
</template>
