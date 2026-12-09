<template>
  <div>
    <div class="d-flex flex-wrap align-center ga-3 mb-3">
      <v-btn-toggle
        :model-value="nivel"
        mandatory
        color="primary"
        density="comfortable"
        data-testid="nivel-fatos"
        @update:model-value="trocar_nivel"
      >
        <v-btn v-for="op in NIVEIS" :key="op.valor" :value="op.valor" :data-valor="op.valor">{{ op.texto }}</v-btn>
      </v-btn-toggle>
      <span v-if="estimativa" class="text-body-2 text-medium-emphasis" data-testid="estimativa-fatos">
        {{ estimativa.fatos }} fatos ≈ {{ estimativa.episodios }} episódios ({{ minutos(estimativa.minutos) }} min)
      </span>
    </div>

    <v-alert
      v-if="erro"
      type="error"
      variant="tonal"
      closable
      class="mb-3"
      data-testid="erro-fatos"
      @click:close="erro = null"
    >
      <div>{{ erro.mensagem }}</div>
      <div v-if="erro.sugestao" class="text-body-2">{{ erro.sugestao }}</div>
    </v-alert>

    <v-progress-linear v-if="carregando" indeterminate color="primary" class="mb-2" />

    <v-card
      v-for="(f, i) in fatos"
      :key="f.id"
      class="mb-2"
      border
      flat
      data-testid="fato"
    >
      <div class="d-flex align-start ga-2 pa-2">
        <v-checkbox-btn
          :model-value="f.selecionado"
          :disabled="f.travado || ocupado"
          density="compact"
          :aria-label="`Marcar fato ${i + 1}`"
          data-testid="marcar-fato"
          @update:model-value="marcar(f.id, !!$event)"
        />
        <div class="flex-grow-1">
          <div class="d-flex flex-wrap align-center ga-2 mb-1">
            <span class="text-caption text-medium-emphasis">p. {{ f.pagina }}</span>
            <v-chip size="x-small" :color="IMPORTANCIA[f.importancia].cor">{{ IMPORTANCIA[f.importancia].texto }}</v-chip>
            <v-chip v-if="f.travado" size="x-small" :prepend-icon="mdiLock" data-testid="fato-travado">
              no episódio {{ f.episodio }}
            </v-chip>
          </div>
          <div class="text-body-2">{{ f.texto }}</div>
        </div>
        <div v-if="!f.travado" class="d-flex align-center">
          <v-btn
            variant="text"
            size="small"
            :icon="mdiArrowUp"
            :disabled="ocupado || i === 0 || fatos[i - 1].travado"
            aria-label="Subir fato"
            data-testid="subir-fato"
            @click="mover(i, -1)"
          />
          <v-btn
            variant="text"
            size="small"
            :icon="mdiArrowDown"
            :disabled="ocupado || i === fatos.length - 1 || fatos[i + 1].travado"
            aria-label="Descer fato"
            data-testid="descer-fato"
            @click="mover(i, 1)"
          />
          <v-btn
            v-if="i < fatos.length - 1 && !fatos[i + 1].travado"
            variant="text"
            size="small"
            :prepend-icon="mdiCallMerge"
            :disabled="ocupado"
            data-testid="juntar-fato"
            @click="juntar(i)"
          >
            Juntar com o próximo
          </v-btn>
        </div>
      </div>
    </v-card>
  </div>
</template>

<script setup lang="ts">
// resumo-fiel-documento · 4.1 · Lista de fatos do documento: nível, estimativa, marcar, mover e juntar.
// O pai salva o nível no projeto (evento `nivel`) e chama recarregar().
import { onMounted, ref } from 'vue'
import { mdiArrowDown, mdiArrowUp, mdiCallMerge, mdiLock } from '@mdi/js'
import { juntar_fatos, listar_fatos, salvar_fatos } from '../../api'
import type { EstimativaFatos, FatoDocumento, NivelResumo, RespostaFatos } from '../../api'

const props = defineProps<{ projetoId: string }>()
const emit = defineEmits<{
  alterado: [resposta: RespostaFatos]
  nivel: [nivel: NivelResumo]
}>()

const NIVEIS: Array<{ valor: NivelResumo; texto: string }> = [
  { valor: 'essencial', texto: 'Essencial' },
  { valor: 'equilibrado', texto: 'Equilibrado' },
  { valor: 'detalhado', texto: 'Detalhado' },
]
const IMPORTANCIA: Record<FatoDocumento['importancia'], { texto: string; cor: string }> = {
  essencial: { texto: 'Essencial', cor: 'primary' },
  relevante: { texto: 'Relevante', cor: 'info' },
  detalhe: { texto: 'Detalhe', cor: 'grey' },
}

const nivel = ref<NivelResumo>('equilibrado')
const fatos = ref<FatoDocumento[]>([])
const estimativa = ref<EstimativaFatos | null>(null)
const carregando = ref(false)
const ocupado = ref(false)
const erro = ref<{ mensagem: string; sugestao?: string } | null>(null)

function minutos(m: number): string {
  return m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

function aplicar(r: RespostaFatos) {
  nivel.value = r.nivel
  fatos.value = r.fatos
  estimativa.value = r.estimativa
}

function falha(e: unknown) {
  const x = e as { message?: string; sugestao?: string }
  erro.value = { mensagem: x?.message || 'Algo deu errado.', sugestao: x?.sugestao }
}

async function recarregar() {
  carregando.value = true
  erro.value = null
  try {
    aplicar(await listar_fatos(props.projetoId))
  } catch (e) {
    falha(e)
  } finally {
    carregando.value = false
  }
}

async function alterar(acao: () => Promise<RespostaFatos>) {
  ocupado.value = true
  erro.value = null
  try {
    const r = await acao()
    aplicar(r)
    emit('alterado', r)
  } catch (e) {
    falha(e)
  } finally {
    ocupado.value = false
  }
}

function itens(lista: FatoDocumento[]) {
  return lista.map((f) => ({ id: f.id, selecionado: f.selecionado }))
}

function marcar(id: string, selecionado: boolean) {
  const lista = fatos.value.map((f) => (f.id === id ? { ...f, selecionado } : f))
  return alterar(() => salvar_fatos(props.projetoId, itens(lista)))
}

function mover(i: number, delta: -1 | 1) {
  const j = i + delta
  if (j < 0 || j >= fatos.value.length) return
  const lista = [...fatos.value]
  ;[lista[i], lista[j]] = [lista[j], lista[i]]
  return alterar(() => salvar_fatos(props.projetoId, itens(lista)))
}

function juntar(i: number) {
  const a = fatos.value[i]
  const b = fatos.value[i + 1]
  if (!a || !b) return
  return alterar(() => juntar_fatos(props.projetoId, a.id, b.id))
}

function trocar_nivel(valor: NivelResumo) {
  if (!valor || valor === nivel.value) return
  emit('nivel', valor)
}

onMounted(recarregar)
defineExpose({ recarregar })
</script>
