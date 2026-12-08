<script setup lang="ts">
// Card de personagem editável (projetos-e-cast · 5.2 · D-9): avatar com a inicial, chip de origem,
// nome, descrição visual, gênero e voz. Não chama a API: o pai persiste pela prop `salvar`; aqui só
// vão os campos alterados e, se o salvamento falhar, os campos voltam ao valor salvo (rollback).
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { mdiAccount, mdiCube, mdiImageFilterHdr } from '@mdi/js'
import { traduzir_campo, type FaixaEtaria, type Personagem, type UsoVoz, type Voz } from '../../api'
import { useFilaStore } from '../../stores/fila'
import { useProjetoAtualStore } from '../../stores/projeto_atual'
import CampoBilingue from './campo_bilingue.vue'
import { vozes_do_seletor } from '../voz/ordem_vozes'
import SeletorVoz from '../voz/seletor_voz.vue'
import TesteCegoVoz from '../voz/teste_cego_voz.vue'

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
const vozes_ordenadas = computed(() => vozes_do_seletor(props.vozes, genero.value, voz.value, faixa.value))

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

// voz-provedores · 2.4 · Teste cego (D5) com o gênero e a faixa do card; a escolha salva só a voz
// pela mesma prop `salvar` (rota existente). Em erro, volta a voz anterior e o modal mostra a falha.
const teste_aberto = ref(false)
async function salvar_voz_teste(nova: string): Promise<void> {
  const anterior = voz.value
  voz.value = nova
  try {
    await props.salvar({ voz: nova })
  } catch (e: unknown) {
    voz.value = anterior
    throw e
  }
}

// Objetos e cenários não têm gênero nem voz.
const eh_personagem = computed(() => !props.personagem.tipo || props.personagem.tipo === 'personagem')
const icone_tipo = computed(() =>
  props.personagem.tipo === 'objeto' ? mdiCube : props.personagem.tipo === 'cenario' ? mdiImageFilterHdr : mdiAccount,
)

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
        :faixa="faixa"
        label="Voz"
        :dono="{ chave: personagem.id, nome: personagem.nome }"
        :uso="uso"
        clearable
        :disabled="salvando || vozes.length === 0"
        style="min-width: 160px; flex: 1"
        data-testid="personagem-voz"
      />
      <v-btn
        variant="text"
        size="small"
        class="align-self-center"
        :disabled="salvando"
        data-testid="personagem-testar-vozes"
        @click="teste_aberto = true"
      >
        Testar vozes
      </v-btn>
      <teste-cego-voz
        v-if="teste_aberto"
        papel="personagem"
        :nome="personagem.nome"
        :genero="genero"
        :faixa="faixa"
        :salvar_voz="salvar_voz_teste"
        @fechar="teste_aberto = false"
      />
    </div>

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
