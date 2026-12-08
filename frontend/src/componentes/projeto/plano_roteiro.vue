<script setup lang="ts">
// Revisão e edição do plano da história (resumo geral + episódios). Não chama a API:
// recebe os dados por props e emite `salvar` com o PlanoEdicao.
import { computed, ref, watch } from 'vue'
import type { EpisodioApi, PlanoEdicao } from '../../api'

interface EpisodioLocal {
  chave: number
  origem: number | null // número do episódio na listagem (null = acrescentado agora)
  titulo: string
  resumo: string
  momentos: string // um por linha
}

const props = defineProps<{
  enredo: string
  episodios: EpisodioApi[]
  com_documento: boolean
  aprovado: boolean
  salvando?: boolean
}>()
const emit = defineEmits<{
  salvar: [plano: PlanoEdicao]
  'update:alterado': [valor: boolean]
}>()

let proxima_chave = 0
const enredo_local = ref('')
const episodios_local = ref<EpisodioLocal[]>([])

function sincronizar() {
  enredo_local.value = props.enredo
  episodios_local.value = props.episodios.map((e) => ({
    chave: proxima_chave++,
    origem: e.numero,
    titulo: e.titulo,
    resumo: e.resumo,
    momentos: (e.momentos ?? []).join('\n'),
  }))
}
// Só o conteúdo do plano re-sincroniza: a listagem atualizada (estado, cenas) não apaga as edições.
watch(
  () => JSON.stringify([props.enredo, props.episodios.map((e) => [e.titulo, e.resumo, e.momentos ?? []])]),
  sincronizar,
  { immediate: true },
)

// Sem documento a lista é editável: acrescentar sempre; remover antes da aprovação (todos) ou, depois,
// só os episódios sem cenas (os novos locais não têm cenas).
const pode_editar_lista = computed(() => !props.com_documento)
function cenas_do(ep: EpisodioLocal): number {
  return props.episodios.find((e) => e.numero === ep.origem)?.cenas ?? 0
}
function pode_remover(ep: EpisodioLocal): boolean {
  return pode_editar_lista.value && (!props.aprovado || cenas_do(ep) === 0)
}

function linhas(texto: string): string[] {
  return texto.split('\n').map((l) => l.trim()).filter((l) => l !== '')
}

function montar_plano(
  enredo: string,
  lista: Array<{ titulo: string; resumo: string; momentos: string }>,
): PlanoEdicao {
  return {
    enredo,
    episodios: lista.map((e, i) => ({
      numero: i + 1,
      titulo: e.titulo.trim(),
      resumo: e.resumo.trim(),
      ...(props.com_documento ? {} : { momentos: linhas(e.momentos) }),
    })),
  }
}

const plano_local = computed(() => montar_plano(enredo_local.value.trim(), episodios_local.value))
const plano_original = computed(() =>
  montar_plano(
    props.enredo.trim(),
    props.episodios.map((e) => ({ titulo: e.titulo, resumo: e.resumo, momentos: (e.momentos ?? []).join('\n') })),
  ),
)

const tem_alteracoes = computed(() => JSON.stringify(plano_local.value) !== JSON.stringify(plano_original.value))
watch(tem_alteracoes, (v) => emit('update:alterado', v))

const valido = computed(
  () =>
    episodios_local.value.length > 0 &&
    episodios_local.value.every(
      (e) =>
        e.titulo.trim() !== '' &&
        e.resumo.trim() !== '' &&
        (props.com_documento || linhas(e.momentos).length > 0),
    ),
)

function acrescentar() {
  episodios_local.value.push({ chave: proxima_chave++, origem: null, titulo: '', resumo: '', momentos: '' })
}

function remover(indice: number) {
  if (episodios_local.value.length > 1) episodios_local.value.splice(indice, 1)
}

function salvar() {
  emit('salvar', plano_local.value)
}

// A etapa salva as edições pendentes antes de aprovar: lê o plano editado e se ele é válido.
const obter_plano = (): PlanoEdicao | null => (valido.value ? plano_local.value : null)
defineExpose({ tem_alteracoes, obter_plano })
</script>

<template>
  <div data-testid="plano-roteiro">
    <v-textarea
      v-model="enredo_local"
      label="Resumo geral"
      rows="4"
      auto-grow
      variant="outlined"
      data-testid="plano-enredo"
    />

    <v-card
      v-for="(ep, i) in episodios_local"
      :key="ep.chave"
      variant="outlined"
      class="mb-3"
      :data-testid="`plano-episodio-${i + 1}`"
    >
      <v-card-title class="text-subtitle-1 d-flex align-center">
        Episódio {{ i + 1 }}
        <v-spacer />
        <v-btn
          v-if="pode_remover(ep)"
          size="small"
          variant="text"
          color="error"
          :disabled="episodios_local.length <= 1"
          :data-testid="`plano-remover-${i + 1}`"
          @click="remover(i)"
        >
          Remover
        </v-btn>
      </v-card-title>
      <v-card-text>
        <v-text-field
          v-model="ep.titulo"
          label="Título"
          variant="outlined"
          density="comfortable"
          :data-testid="`plano-titulo-${i + 1}`"
        />
        <v-textarea
          v-model="ep.resumo"
          label="Resumo"
          rows="2"
          auto-grow
          variant="outlined"
          :data-testid="`plano-resumo-${i + 1}`"
        />
        <v-textarea
          v-if="!com_documento"
          v-model="ep.momentos"
          label="Momentos (um por linha)"
          rows="3"
          auto-grow
          variant="outlined"
          :data-testid="`plano-momentos-${i + 1}`"
        />
      </v-card-text>
    </v-card>

    <div class="d-flex align-center ga-3">
      <v-btn v-if="pode_editar_lista" variant="tonal" data-testid="plano-acrescentar" @click="acrescentar">
        Acrescentar episódio
      </v-btn>
      <v-spacer />
      <span v-if="tem_alteracoes" class="text-warning text-body-2" data-testid="plano-alterado">Edições não salvas</span>
      <v-btn
        color="primary"
        :disabled="!tem_alteracoes || !valido || salvando"
        :loading="salvando"
        data-testid="plano-salvar"
        @click="salvar"
      >
        Salvar plano
      </v-btn>
    </div>
  </div>
</template>
