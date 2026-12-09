<script setup lang="ts">
// Card de personagem editável (projetos-e-cast · 5.2 · D-9): avatar com a inicial, chip de origem,
// nome, descrição visual, gênero e voz. Não chama a API: o pai persiste pela prop `salvar`; aqui só
// vão os campos alterados e, se o salvamento falhar, os campos voltam ao valor salvo (rollback).
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { mdiAccount, mdiCube, mdiImageFilterHdr } from '@mdi/js'
import { traduzir_campo, type FaixaEtaria, type Personagem, type UsoVoz, type Voz, type VozLocalApi } from '../../api'
import { useFilaStore } from '../../stores/fila'
import { useProjetoAtualStore } from '../../stores/projeto_atual'
import CampoBilingue from './campo_bilingue.vue'
import { vozes_do_seletor, vozes_em_uso } from '../voz/ordem_vozes'
import SeletorVoz from '../voz/seletor_voz.vue'
import CriarVoz from '../voz/criar_voz.vue'

type Genero = 'feminino' | 'masculino' | null
export interface AlteracoesPersonagem {
  nome?: string
  descricao_visual?: string
  descricao_visual_en?: string | null
  genero?: Genero
  faixa_etaria?: FaixaEtaria | null
  voz?: string | null
}

const props = defineProps<{
  personagem: Personagem
  vozes: Voz[]
  uso?: UsoVoz[]
  salvar: (alteracoes: AlteracoesPersonagem) => Promise<void>
}>()
// `vozes-alteradas`: uma voz foi criada aqui; o pai recarrega o catálogo de vozes.
const emit = defineEmits<{ (e: 'vozes-alteradas'): void }>()

const nome = ref(props.personagem.nome)
const descricao = ref(props.personagem.descricao_visual)
const descricao_en = ref(props.personagem.descricao_visual_en ?? '')
const genero = ref<Genero>(props.personagem.genero)
const faixa = ref<FaixaEtaria>(props.personagem.faixa_etaria ?? 'adulto')
const voz = ref<string | null>(props.personagem.voz)
const salvando = ref(false)
const erro = ref<string | null>(null)

function sincronizar(): void {
  nome.value = props.personagem.nome
  descricao.value = props.personagem.descricao_visual
  descricao_en.value = props.personagem.descricao_visual_en ?? ''
  genero.value = props.personagem.genero
  faixa.value = props.personagem.faixa_etaria ?? 'adulto'
  voz.value = props.personagem.voz
}
watch(() => props.personagem, sincronizar)

const generos = [
  { valor: 'feminino', titulo: 'Feminino' },
  { valor: 'masculino', titulo: 'Masculino' },
  { valor: null, titulo: 'Não definido' },
]

// Só as vozes do gênero escolhido no card (mesmo antes de salvar), com pt-BR e misturas primeiro (D6).
const vozes_ordenadas = computed(() => vozes_do_seletor(props.vozes, genero.value, voz.value))

const faixas = [
  { valor: 'crianca', titulo: 'Criança' },
  { valor: 'adulto', titulo: 'Adulto' },
  { valor: 'idoso', titulo: 'Idoso' },
]

const alteracoes = computed<AlteracoesPersonagem>(() => {
  const p = props.personagem
  const a: AlteracoesPersonagem = {}
  const nome_limpo = nome.value.trim()
  if (nome_limpo !== p.nome) a.nome = nome_limpo
  if (descricao.value !== p.descricao_visual) a.descricao_visual = descricao.value
  if (descricao_en.value !== (p.descricao_visual_en ?? '')) a.descricao_visual_en = descricao_en.value.trim() === '' ? null : descricao_en.value
  if (genero.value !== p.genero) a.genero = genero.value
  if (faixa.value !== (p.faixa_etaria ?? 'adulto')) a.faixa_etaria = faixa.value
  if (voz.value !== p.voz) a.voz = voz.value
  return a
})
const alterado = computed(() => Object.keys(alteracoes.value).length > 0)

async function salvar_alteracoes(): Promise<void> {
  if (!alterado.value || salvando.value) return
  salvando.value = true
  erro.value = null
  try {
    await props.salvar(alteracoes.value)
  } catch (e: unknown) {
    sincronizar()
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível salvar o personagem.'
  } finally {
    salvando.value = false
  }
}

// Tradução da ficha (4.3): job `traducao:<projeto>:personagem:<id>:visual`; ao terminar, recarrega.
const fila = useFilaStore()
const enviando = ref(false)
const referencia_job = computed(() => `traducao:${props.personagem.projeto_id}:personagem:${props.personagem.id}:visual`)
const traduzindo = computed(
  () =>
    enviando.value ||
    fila.jobs.some((j) => j.referencia === referencia_job.value && (j.status === 'pendente' || j.status === 'executando')),
)
const desligar = fila.observar((job, anterior) => {
  if (job.referencia !== referencia_job.value) return
  if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) {
    void useProjetoAtualStore().recarregar_personagens()
  }
})
onBeforeUnmount(desligar)

async function traduzir(direcao: 'pt_en' | 'en_pt'): Promise<void> {
  if (traduzindo.value) return
  enviando.value = true
  try {
    const { jobs } = await traduzir_campo(props.personagem.projeto_id, {
      alvo: 'personagem',
      chave: props.personagem.id,
      campo: 'visual',
      direcao,
    })
    for (const j of jobs ?? []) fila.aplicar(j as never)
  } catch (e: unknown) {
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível traduzir a ficha.'
  } finally {
    enviando.value = false
  }
}

// Objetos e cenários não têm gênero nem voz.
const eh_personagem = computed(() => !props.personagem.tipo || props.personagem.tipo === 'personagem')
const icone_tipo = computed(() =>
  props.personagem.tipo === 'objeto' ? mdiCube : props.personagem.tipo === 'cenario' ? mdiImageFilterHdr : mdiAccount,
)

// voz-exclusiva-personagem · 5.2 · D6 · No modo "personagens", personagem sem voz salva mostra "Sem voz"
// e "Criar voz": o modal abre com gênero e faixa do personagem e a voz salva (`voxcpm/<id>`) é atribuída
// pela mesma prop `salvar` da troca de voz (o pai persiste e recarrega os personagens).
const projeto_atual = useProjetoAtualStore()
const sem_voz = computed(
  () => eh_personagem.value && projeto_atual.projeto?.modo_voz === 'personagens' && !props.personagem.voz?.trim(),
)
const criando_voz = ref(false)

// voz-exclusiva-personagem · 5.3 · Vozes dos outros personagens e do narrador ficam desativadas no seletor.
const em_uso = computed(() =>
  vozes_em_uso(projeto_atual.personagens, projeto_atual.projeto?.voz_narrador, props.personagem.id),
)

async function atribuir_voz_criada(nova: VozLocalApi): Promise<void> {
  emit('vozes-alteradas')
  salvando.value = true
  erro.value = null
  try {
    await props.salvar({ voz: nova.voz_id })
  } catch (e: unknown) {
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível atribuir a voz criada.'
  } finally {
    salvando.value = false
  }
}

defineExpose({ vozes_ordenadas, genero, faixa })
</script>

<template>
  <v-card variant="outlined" class="pa-4" data-testid="card-personagem">
    <div class="d-flex align-center ga-3 mb-3">
      <v-avatar v-if="eh_personagem" color="primary" size="40" data-testid="personagem-avatar">
        {{ (personagem.nome.trim()[0] ?? '?').toUpperCase() }}
      </v-avatar>
      <v-avatar v-else color="primary" size="40" data-testid="personagem-icone-tipo">
        <v-icon :icon="icone_tipo" />
      </v-avatar>
      <div class="text-subtitle-1 flex-grow-1 text-truncate">{{ personagem.nome }}</div>
      <v-chip
        size="small"
        variant="tonal"
        :color="personagem.origem === 'modelo' ? 'info' : 'primary'"
        data-testid="personagem-origem"
      >
        {{ personagem.origem === 'modelo' ? 'Modelo' : 'Você' }}
      </v-chip>
      <v-chip v-if="sem_voz" size="small" variant="tonal" color="error" data-testid="chip-sem-voz">Sem voz</v-chip>
    </div>

    <v-text-field
      v-model="nome"
      label="Nome"
      variant="outlined"
      density="comfortable"
      :disabled="salvando"
      data-testid="personagem-nome"
    />
    <campo-bilingue
      v-model:pt="descricao"
      v-model:en="descricao_en"
      rotulo="Ficha"
      :pt_salvo="personagem.descricao_visual"
      :en_salvo="personagem.descricao_visual_en ?? null"
      :desatualizada="personagem.traducao_desatualizada ?? false"
      :traduzindo="traduzindo"
      :max="400"
      :data_testid_base="`personagem-${personagem.id}-visual`"
      data-testid="personagem-descricao"
      @traduzir="traduzir"
    />
    <div v-if="eh_personagem" class="d-flex flex-wrap ga-3">
      <v-select
        v-model="genero"
        :items="generos"
        item-value="valor"
        item-title="titulo"
        label="Gênero"
        variant="outlined"
        density="comfortable"
        :disabled="salvando"
        style="min-width: 160px; flex: 1"
        data-testid="personagem-genero"
      />
      <v-select
        v-model="faixa"
        :items="faixas"
        item-value="valor"
        item-title="titulo"
        label="Faixa etária"
        variant="outlined"
        density="comfortable"
        :disabled="salvando"
        style="min-width: 160px; flex: 1"
        data-testid="personagem-faixa"
      />
      <seletor-voz
        v-model="voz"
        :items="vozes_ordenadas"
        label="Voz"
        :dono="{ chave: personagem.id, nome: personagem.nome }"
        :uso="uso"
        :em_uso="em_uso"
        clearable
        :disabled="salvando || vozes.length === 0"
        style="min-width: 160px; flex: 1"
        data-testid="personagem-voz"
      />
    </div>
    <div v-if="sem_voz" class="d-flex justify-end mb-3">
      <v-btn
        variant="tonal"
        color="primary"
        size="small"
        :disabled="salvando"
        data-testid="btn-criar-voz-personagem"
        @click="criando_voz = true"
      >
        Criar voz
      </v-btn>
    </div>
    <criar-voz
      v-if="criando_voz"
      :genero_inicial="personagem.genero"
      :faixa_inicial="personagem.faixa_etaria ?? null"
      @salva="atribuir_voz_criada"
      @fechar="criando_voz = false"
    />

    <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-3" data-testid="personagem-erro">
      {{ erro }}
    </v-alert>

    <div class="d-flex justify-end">
      <v-btn
        color="primary"
        :disabled="!alterado"
        :loading="salvando"
        data-testid="personagem-salvar"
        @click="salvar_alteracoes"
      >
        Salvar
      </v-btn>
    </div>
  </v-card>
</template>
