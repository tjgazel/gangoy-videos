<script setup lang="ts">
// Configuração de voz do projeto (voz-e-montagem-na-tela · D1/D2): modo (narrado / personagens),
// voz do narrador e voz de cada personagem. Quem persiste é o pai, pelas funções recebidas por prop;
// aqui o valor é aplicado de forma otimista e volta ao anterior (rollback) se o salvamento falhar.
// vozes-padrao · 4.5 · Ao lado de "Criar voz": o aviso das vozes padrão (fechar marca como visto)
// e "Restaurar vozes padrão", habilitado só quando falta alguma.
import { computed, onMounted, ref, watch } from 'vue'
import {
  fechar_aviso_vozes_padrao,
  obter_vozes_padrao,
  restaurar_vozes_padrao,
  type Personagem,
  type UsoVoz,
  type Voz,
} from '../../api'
import SeletorVoz from './seletor_voz.vue'
import CriarVoz from './criar_voz.vue'
import { mesma_voz, vozes_em_uso } from './ordem_vozes'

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

// voz-exclusiva-personagem · 5.3 · Vozes salvas no projeto (narrador e personagens): no seletor de cada
// dono, as dos outros ficam desativadas com "em uso por <nome>".
const personagens_salvos = computed(() => props.personagens.map((p) => ({ ...p, voz: vozes_salvas.value[p.id] ?? null })))
function em_uso_de(dono: string): Record<string, string> {
  return vozes_em_uso(personagens_salvos.value, narrador_local.value, dono)
}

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
  // voz só como padrão, e escolher essa mesma voz no seletor precisa gravá-la.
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

// vozes-padrao · 4.5 · Estado das vozes padrão. Falha ao ler não bloqueia a tela: só some o aviso.
const faltam_padrao = ref(0)
const aviso_padrao = ref<'pendente' | 'visto' | null>(null)
const restaurando = ref(false)

async function carregar_vozes_padrao(): Promise<void> {
  try {
    const r = await obter_vozes_padrao()
    faltam_padrao.value = r.faltam
    aviso_padrao.value = r.aviso
  } catch {
    faltam_padrao.value = 0
    aviso_padrao.value = null
  }
}

onMounted(() => {
  void carregar_vozes_padrao()
})

async function fechar_aviso_padrao(): Promise<void> {
  aviso_padrao.value = 'visto'
  try {
    await fechar_aviso_vozes_padrao()
  } catch (e: unknown) {
    erro.value = mensagem_de(e, 'Não foi possível fechar o aviso das vozes padrão.')
  }
}

// vozes-padrao · 4.6 · Voz apagada no seletor: recarrega a lista e o estado do "Restaurar".
function ao_excluir_voz(): void {
  emit('vozes-alteradas')
  void carregar_vozes_padrao()
}

async function restaurar_padrao(): Promise<void> {
  restaurando.value = true
  erro.value = null
  try {
    await restaurar_vozes_padrao()
    faltam_padrao.value = 0
    emit('vozes-alteradas')
  } catch (e: unknown) {
    erro.value = mensagem_de(e, 'Não foi possível restaurar as vozes padrão.')
  } finally {
    restaurando.value = false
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
      <div class="mt-3" style="max-width: 520px">
        <seletor-voz
          :model-value="narrador_local"
          :items="vozes"
          :disabled="desabilitado || vozes.length === 0"
          label="Voz do narrador"
          :dono="{ chave: 'narrador', nome: 'Narrador' }"
          :uso="uso"
          :em_uso="em_uso_de('narrador')"
          style="max-width: 360px; flex: 1"
          data-testid="select-voz-narrador"
          excluir
          @update:model-value="trocar_voz_narrador"
          @vozes-alteradas="ao_excluir_voz"
        />
      </div>

      <div v-if="modo_local === 'personagens'" class="d-flex flex-column ga-2 mt-2" style="max-width: 520px">
        <div v-for="(personagem, indice) in personagens" :key="personagem.id">
          <seletor-voz
            :model-value="vozes_personagens[personagem.id]"
            :items="vozes"
            :disabled="desabilitado || vozes.length === 0"
            :label="personagem.nome"
            :dono="{ chave: personagem.id, nome: personagem.nome }"
            :uso="uso"
            :em_uso="em_uso_de(personagem.id)"
            :genero="personagem.genero"
            style="max-width: 360px; flex: 1"
            :data-testid="`select-voz-p-${indice}`"
            excluir
            @update:model-value="(v: unknown) => trocar_voz_personagem(personagem, v)"
            @vozes-alteradas="ao_excluir_voz"
          />
        </div>
      </div>

      <v-alert
        v-if="aviso_padrao === 'pendente'"
        type="info"
        variant="tonal"
        density="compact"
        class="mt-3"
        style="max-width: 520px"
        data-testid="aviso-vozes-padrao"
      >
        <div class="d-flex align-center ga-2">
          <span class="flex-grow-1">As 14 vozes padrão estão prontas para usar.</span>
          <v-btn
            variant="text"
            size="small"
            aria-label="Fechar o aviso"
            data-testid="fechar-aviso-vozes-padrao"
            @click="fechar_aviso_padrao"
          >
            Fechar
          </v-btn>
        </div>
      </v-alert>

      <div class="d-flex flex-wrap ga-2 mt-3">
        <v-btn variant="tonal" size="small" :disabled="desabilitado" data-testid="btn-criar-voz" @click="criando_voz = true">
          Criar voz
        </v-btn>
        <v-btn
          variant="text"
          size="small"
          :disabled="desabilitado || restaurando || faltam_padrao <= 0"
          :loading="restaurando"
          data-testid="btn-restaurar-vozes-padrao"
          @click="restaurar_padrao"
        >
          Restaurar vozes padrão
        </v-btn>
      </div>

      <criar-voz v-if="criando_voz" @salva="emit('vozes-alteradas')" @fechar="criando_voz = false" />

      <div v-if="vozes.length === 0" class="text-caption text-medium-emphasis mt-2" data-testid="notica-sem-motor">
        Nenhuma voz disponível. Instale o VoxCPM2 no painel Sistema, em Ferramentas, e volte para ver as opções.
      </div>

      <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mt-3" data-testid="erro-config">
        {{ erro }}
      </v-alert>
    </v-card-text>
  </v-card>
</template>
