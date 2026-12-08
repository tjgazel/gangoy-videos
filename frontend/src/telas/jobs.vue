<!-- Tela Jobs (fila-e-historico-jobs D5/D6): histórico paginado (50 por página) com filtro por
     situação, ações por estado e "Limpar concluídos" com confirmação. Recarrega a página atual
     (debounce de 500 ms) quando um job muda ou é removido. -->
<template>
  <v-container data-testid="tela-jobs">
    <CabecalhoPagina titulo="Jobs" subtitulo="Histórico dos trabalhos em segundo plano." />

    <div class="d-flex flex-wrap align-center ga-2 mb-3">
      <v-chip-group :model-value="filtro" mandatory selected-class="text-primary" @update:model-value="escolher">
        <v-chip
          v-for="f in FILTROS"
          :key="f.valor"
          :value="f.valor"
          filter
          variant="outlined"
          :data-testid="`filtro-${f.valor || 'todos'}`"
          >{{ f.texto }}</v-chip
        >
      </v-chip-group>
      <v-spacer />
      <v-btn variant="outlined" data-testid="limpar-concluidos" @click="dialogo = true">Limpar concluídos</v-btn>
    </div>

    <p v-if="erro" class="text-error mb-2" data-testid="erro-jobs">{{ erro }}</p>

    <v-sheet
      v-if="selecionados.length > 0"
      class="d-flex flex-wrap align-center ga-2 pa-2 mb-2"
      border
      rounded
      data-testid="barra-lote"
    >
      <span class="mr-2">{{ selecionados.length }} {{ selecionados.length === 1 ? 'selecionado' : 'selecionados' }}</span>
      <v-btn
        size="small"
        variant="outlined"
        :disabled="aplicaveis_tentar.length === 0 || em_lote"
        data-testid="lote-tentar"
        @click="em_lote_acao('tentar')"
        >Tentar de novo ({{ aplicaveis_tentar.length }})</v-btn
      >
      <v-btn
        size="small"
        variant="outlined"
        :disabled="aplicaveis_descartar.length === 0 || em_lote"
        data-testid="lote-descartar"
        @click="em_lote_acao('descartar')"
        >Descartar ({{ aplicaveis_descartar.length }})</v-btn
      >
      <v-btn size="small" variant="text" data-testid="lote-limpar" @click="selecionados = []">Limpar seleção</v-btn>
    </v-sheet>

    <v-data-table-server
      v-model:page="pagina"
      :headers="colunas"
      :items="jobs"
      :items-length="total"
      :items-per-page="POR_PAGINA"
      :loading="carregando"
      item-value="id"
      hide-default-footer
      no-data-text="Nenhum job por aqui."
      data-testid="tabela-jobs"
    >
      <template #[`header.selecao`]>
        <v-checkbox-btn
          :model-value="todos_marcados"
          :indeterminate="algum_marcado && !todos_marcados"
          density="compact"
          aria-label="Selecionar todos"
          data-testid="selecionar-todos"
          @update:model-value="marcar_todos"
        />
      </template>
      <template #item="{ item }">
        <tr :data-testid="`linha-${item.id}`">
          <td>
            <v-checkbox-btn
              :model-value="selecionados.includes(item.id)"
              density="compact"
              :aria-label="`Selecionar ${item.id}`"
              :data-testid="`selecionar-${item.id}`"
              @update:model-value="alternar(item.id, $event)"
            />
          </td>
          <td>
            <div class="font-weight-medium">{{ rotulo_referencia(item.referencia, item.nome) }}</div>
            <v-chip size="x-small" :color="ui(item).cor" class="mt-1">{{ ui(item).texto }}</v-chip>
            <div v-if="item.status === 'erro'" class="mt-1 text-body-2">
              <div v-if="item.mensagem" class="text-error">{{ item.mensagem }}</div>
              <div v-if="item.sugestao">{{ item.sugestao }}</div>
            </div>
          </td>
          <td>{{ titulo_projeto(item.projeto_id) }}</td>
          <td>{{ item.gpu ?? '—' }}</td>
          <td>{{ hora(item.criado_em) }}</td>
          <td>{{ termino(item) }}</td>
          <td class="text-right text-no-wrap">
            <v-btn
              v-if="item.status === 'pendente' || item.status === 'executando'"
              size="small"
              variant="text"
              data-testid="acao-cancelar"
              @click="agir(() => fila.cancelar(item.id))"
              >Cancelar</v-btn
            >
            <v-btn
              v-if="item.status === 'erro' || item.status === 'interrompido'"
              size="small"
              variant="text"
              data-testid="acao-tentar"
              @click="agir(() => fila.retomar(item.id))"
              >Tentar de novo</v-btn
            >
            <v-btn
              v-if="item.status === 'erro' || item.status === 'interrompido' || item.status === 'concluido'"
              size="small"
              variant="text"
              data-testid="acao-descartar"
              @click="agir(() => fila.descartar(item.id))"
              >Descartar</v-btn
            >
          </td>
        </tr>
      </template>
    </v-data-table-server>

    <v-pagination v-if="paginas > 1" v-model="pagina" :length="paginas" class="mt-3" data-testid="paginacao" />

    <v-dialog v-model="dialogo" max-width="440">
      <v-card>
        <v-card-title>Limpar concluídos</v-card-title>
        <v-card-text>
          Remove do histórico só os jobs concluídos. Os com erro e os interrompidos continuam até serem descartados.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" data-testid="cancelar-limpeza" @click="dialogo = false">Voltar</v-btn>
          <v-btn color="primary" variant="flat" data-testid="confirmar-limpeza" @click="limpar">Limpar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { historico_jobs, listar_projetos } from '../api'
import type { JobResposta } from '../api'
import { useFilaStore } from '../stores/fila'
import { STATUS_UI, rotulo_referencia } from '../rotulos'
import CabecalhoPagina from '../componentes/base/cabecalho_pagina.vue'

const POR_PAGINA = 50
const FILTROS = [
  { valor: '', texto: 'Todos' },
  { valor: 'pendente', texto: 'Pendente' },
  { valor: 'executando', texto: 'Executando' },
  { valor: 'concluido', texto: 'Concluído' },
  { valor: 'erro', texto: 'Erro' },
  { valor: 'interrompido', texto: 'Interrompido' },
]
const colunas = [
  { title: '', key: 'selecao', sortable: false, width: 48 },
  { title: 'Trabalho', key: 'nome', sortable: false },
  { title: 'Projeto', key: 'projeto_id', sortable: false },
  { title: 'GPU', key: 'gpu', sortable: false },
  { title: 'Criado', key: 'criado_em', sortable: false },
  { title: 'Término', key: 'finalizado_em', sortable: false },
  { title: 'Ações', key: 'acoes', sortable: false, align: 'end' as const },
]

const route = useRoute()
const fila = useFilaStore()

const inicial = String(route.query.status ?? '')
const filtro = ref(FILTROS.some((f) => f.valor === inicial) ? inicial : '')
const pagina = ref(1)
const jobs = ref<JobResposta[]>([])
const total = ref(0)
const carregando = ref(false)
const erro = ref('')
const dialogo = ref(false)
const projetos = ref<Record<string, string>>({})
const selecionados = ref<string[]>([])
const em_lote = ref(false)

const paginas = computed(() => Math.max(1, Math.ceil(total.value / POR_PAGINA)))

const FINALIZADOS = ['concluido', 'erro', 'interrompido']
const RETOMAVEIS = ['erro', 'interrompido']
const sel_jobs = computed(() => jobs.value.filter((j) => selecionados.value.includes(j.id)))
const aplicaveis_tentar = computed(() => sel_jobs.value.filter((j) => RETOMAVEIS.includes(j.status)))
const aplicaveis_descartar = computed(() => sel_jobs.value.filter((j) => FINALIZADOS.includes(j.status)))
const todos_marcados = computed(() => jobs.value.length > 0 && selecionados.value.length === jobs.value.length)
const algum_marcado = computed(() => selecionados.value.length > 0)

function alternar(id: string, marcado: unknown) {
  const sem = selecionados.value.filter((x) => x !== id)
  selecionados.value = marcado ? [...sem, id] : sem
}

function marcar_todos(marcado: unknown) {
  selecionados.value = marcado ? jobs.value.map((j) => j.id) : []
}

async function em_lote_acao(tipo: 'tentar' | 'descartar') {
  const alvo = tipo === 'tentar'
    ? [...aplicaveis_tentar.value].sort((a, b) => (a.criado_em ?? 0) - (b.criado_em ?? 0))
    : aplicaveis_descartar.value
  em_lote.value = true
  let falhas = 0
  for (const j of alvo) {
    try {
      await (tipo === 'tentar' ? fila.retomar(j.id) : fila.descartar(j.id))
    } catch {
      falhas++
    }
  }
  em_lote.value = false
  erro.value = falhas > 0 ? `${falhas} de ${alvo.length} ações falharam.` : ''
  selecionados.value = []
  await carregar()
  // carregar() limpa o erro em caso de sucesso: reafirma o resumo do lote.
  if (falhas > 0 && !erro.value) erro.value = `${falhas} de ${alvo.length} ações falharam.`
}

function ui(job: JobResposta) {
  return STATUS_UI[job.status] ?? STATUS_UI.pendente
}

function titulo_projeto(id?: string | null): string {
  return (id && projetos.value[id]) || '—'
}

function hora(ms?: number | null): string {
  if (!ms) return '—'
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function duracao(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const seg = s % 60
  if (h > 0) return `${h} h ${m} min`
  if (m > 0) return `${m} min ${seg} s`
  return `${seg} s`
}

function termino(job: JobResposta): string {
  if (!job.finalizado_em) return ''
  const base = `terminou ${hora(job.finalizado_em)}`
  // Jobs anteriores à migration 019 têm término = criação: sem duração real, só a hora.
  return job.criado_em && job.finalizado_em > job.criado_em
    ? `${base} · ${duracao(job.finalizado_em - job.criado_em)}`
    : base
}

async function carregar() {
  carregando.value = true
  try {
    const r = await historico_jobs(pagina.value, filtro.value || undefined)
    jobs.value = r.jobs
    selecionados.value = selecionados.value.filter((id) => r.jobs.some((j) => j.id === id))
    total.value = r.total
    erro.value = ''
  } catch {
    erro.value = 'Não foi possível carregar os jobs.'
  } finally {
    carregando.value = false
  }
}

function escolher(valor: string | undefined) {
  const novo = valor ?? ''
  if (novo === filtro.value) return
  filtro.value = novo
  selecionados.value = []
  if (pagina.value === 1) void carregar()
  else pagina.value = 1
}

async function agir(acao: () => Promise<unknown>) {
  try {
    await acao()
    erro.value = ''
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Não foi possível concluir a ação.'
  }
  void carregar()
}

async function limpar() {
  dialogo.value = false
  await agir(() => fila.limpar_concluidos())
}

let temporizador: ReturnType<typeof setTimeout> | null = null
function agendar() {
  if (temporizador) clearTimeout(temporizador)
  temporizador = setTimeout(() => {
    temporizador = null
    void carregar()
  }, 500)
}

watch(pagina, () => {
  selecionados.value = []
  void carregar()
})
// O alerta do dock pode abrir /jobs?status=erro com a tela já aberta: o filtro segue a query.
watch(
  () => route.query.status,
  (s) => {
    const valor = String(s ?? '')
    escolher(FILTROS.some((f) => f.valor === valor) ? valor : '')
  },
)
// Atualização de job (observar) e remoção (jobs_removidos mexe em fila.jobs): recarrega a página atual.
watch(() => fila.jobs, agendar, { deep: true })
const parar = fila.observar(agendar)

onMounted(async () => {
  void carregar()
  try {
    const lista = await listar_projetos()
    projetos.value = Object.fromEntries(lista.map((p) => [p.id, p.titulo]))
  } catch {
    // sem a lista de projetos, a coluna mostra "—"
  }
})

onBeforeUnmount(() => {
  parar()
  if (temporizador) clearTimeout(temporizador)
})
</script>
