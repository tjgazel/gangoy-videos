<!-- estudar-referencias · 4.1 · Tela Referências (spec estudo-referencias — "Tela Referências"):
     cadastro por link ou arquivo, lista dos canais com estado, seleção editável de 1 a 10 vídeos,
     "Estudar" (salva a seleção se mudou e enfileira) e progresso. Recarrega a cada 3 s as
     referências em "listando" ou "estudando"; o % de cada vídeo vem do store da fila (SSE). -->
<template>
  <v-container data-testid="tela-referencias">
    <CabecalhoPagina titulo="Referências" subtitulo="Canais e vídeos estudados localmente para guiar o estilo." />

    <div class="d-flex flex-wrap align-start ga-2 mb-3">
      <v-text-field
        v-model="link"
        label="Link do canal ou vídeo do YouTube"
        density="comfortable"
        hide-details
        class="flex-grow-1"
        style="min-width: 280px"
        data-testid="campo-link-referencia"
        @keyup.enter="adicionar"
      />
      <v-btn
        color="primary"
        variant="flat"
        :loading="adicionando"
        :disabled="!link.trim()"
        data-testid="btn-adicionar-referencia"
        @click="adicionar"
        >Adicionar</v-btn
      >
      <v-btn
        variant="outlined"
        :prepend-icon="mdiUpload"
        :loading="enviando"
        data-testid="btn-enviar-arquivo-referencia"
        @click="seletor?.click()"
        >Enviar arquivo de vídeo</v-btn
      >
      <input
        ref="seletor"
        type="file"
        accept=".mp4,.mkv,.webm,.mov"
        hidden
        data-testid="arquivo-referencia"
        @change="enviar_arquivo"
      />
    </div>
    <v-progress-linear v-if="enviando" :model-value="progresso_envio" color="primary" class="mb-3" />

    <v-alert
      v-if="erro"
      type="error"
      variant="tonal"
      closable
      class="mb-3"
      data-testid="erro-referencias"
      @click:close="erro = null"
    >
      <div>{{ erro.mensagem }}</div>
      <div v-if="erro.sugestao" class="text-body-2">{{ erro.sugestao }}</div>
    </v-alert>

    <EstadoTela v-if="carregando" estado="carregando" />
    <EstadoTela
      v-else-if="referencias.length === 0"
      estado="vazio"
      texto_vazio="Nenhuma referência ainda. Cole o link de um canal ou envie um vídeo."
    />

    <v-card v-for="ref in referencias" :key="ref.id" class="mb-3" border flat data-testid="linha-referencia">
      <div class="d-flex flex-wrap align-center ga-3 pa-3">
        <v-btn
          variant="text"
          :icon="aberta === ref.id ? mdiChevronUp : mdiChevronDown"
          :aria-label="aberta === ref.id ? `Fechar ${ref.nome}` : `Abrir ${ref.nome}`"
          data-testid="abrir-referencia"
          @click="alternar(ref.id)"
        />
        <div class="flex-grow-1">
          <div class="font-weight-medium">{{ ref.nome }}</div>
          <div class="text-body-2 text-medium-emphasis">
            {{ TIPOS[ref.tipo] }} · {{ ref.idioma ?? 'idioma ?' }} · {{ estudados(ref) }} de {{ selecionados(ref) }} estudados · {{ ref.videos.length }} vídeos
          </div>
          <!-- estudio-base · 4.6 · canais que esta referência inspira -->
          <div v-if="ref.canais?.length" class="text-body-2 text-medium-emphasis mt-1" data-testid="canais-referencia">
            Usada em: {{ ref.canais.map((c) => c.nome).join(', ') }}
          </div>
        </div>
        <v-chip size="small" :color="ui_estado(ref.estado).cor" :prepend-icon="ui_estado(ref.estado).icone">
          {{ ui_estado(ref.estado).texto }}
        </v-chip>
        <v-btn
          variant="text"
          :icon="mdiDelete"
          :aria-label="`Excluir ${ref.nome}`"
          data-testid="excluir-referencia"
          @click="excluindo = ref"
        />
      </div>
      <div v-if="ref.estado === 'erro' && ref.erro" class="px-4 pb-2 text-error text-body-2">{{ ref.erro }}</div>
      <v-progress-linear
        v-if="ref.estado === 'listando' || ref.estado === 'estudando'"
        :indeterminate="ref.estado === 'listando'"
        :model-value="progresso_ref(ref)"
        color="info"
      />

      <div v-if="aberta === ref.id" class="pa-3" data-testid="detalhe-referencia">
        <v-table density="compact">
          <tbody>
            <tr v-for="v in ref.videos" :key="v.id" :data-testid="`video-${v.video_id}`">
              <td style="width: 48px">
                <v-checkbox-btn
                  :model-value="selecao.includes(v.video_id)"
                  density="compact"
                  :aria-label="`Selecionar ${v.titulo}`"
                  data-testid="selecao-video"
                  @update:model-value="marcar(v.video_id, $event)"
                />
              </td>
              <td>{{ v.titulo }}</td>
              <td class="text-no-wrap">{{ mmss(v.duracao_s) }}</td>
              <td class="text-no-wrap">{{ v.views === null ? '—' : `${v.views.toLocaleString('pt-BR')} views` }}</td>
              <td class="text-no-wrap">{{ data_video(ref, v) }}</td>
              <td class="text-no-wrap">
                <v-chip size="x-small" :color="ui_video(v.estado).cor" :prepend-icon="ui_video(v.estado).icone">
                  {{ ui_video(v.estado).texto }}{{ pct_video(ref, v) }}
                </v-chip>
                <div v-if="v.estado === 'erro' && v.erro" class="text-error text-body-2">{{ v.erro }}</div>
              </td>
            </tr>
          </tbody>
        </v-table>
        <div class="d-flex align-center ga-3 mt-3">
          <span data-testid="contador-selecao">{{ selecao.length }} de {{ MIN_SELECAO }}–{{ MAX_SELECAO }}</span>
          <v-spacer />
          <v-btn
            color="primary"
            variant="flat"
            :loading="estudando"
            :disabled="!pode_estudar(ref)"
            data-testid="btn-estudar-referencia"
            @click="estudar(ref)"
            >Estudar</v-btn
          >
        </div>
        <!-- estudar-referencias · 4.2 · Ficha do canal e fichas dos vídeos estudados. -->
        <div data-testid="area-ficha" class="mt-3">
          <FichaReferencia :referencia="ref" />
        </div>
      </div>
    </v-card>

    <v-dialog :model-value="excluindo !== null" max-width="440" @update:model-value="excluindo = null">
      <v-card>
        <v-card-title>Excluir referência</v-card-title>
        <v-card-text>Apaga "{{ excluindo?.nome }}", as fichas e os quadros guardados.</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" data-testid="cancelar-exclusao" @click="excluindo = null">Voltar</v-btn>
          <v-btn color="error" variant="flat" data-testid="confirmar-exclusao" @click="excluir">Excluir</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  mdiAlertCircle,
  mdiCheckCircle,
  mdiChevronDown,
  mdiChevronUp,
  mdiCircleOutline,
  mdiDelete,
  mdiProgressClock,
  mdiSync,
  mdiUpload,
} from '@mdi/js'
import {
  cadastrar_referencia,
  definir_selecao_referencia,
  enviar_arquivo_referencia,
  estudar_referencia,
  excluir_referencia,
  listar_referencias,
  obter_referencia,
} from '../api'
import { MAX_SELECAO, MIN_SELECAO } from '@compartilhado/contratos/referencias'
import type { Referencia, VideoReferencia } from '@compartilhado/contratos/referencias'
import { useFilaStore } from '../stores/fila'
import CabecalhoPagina from '../componentes/base/cabecalho_pagina.vue'
import EstadoTela from '../componentes/base/estado_tela.vue'
import FichaReferencia from '../componentes/referencias/ficha_referencia.vue'

interface Ui {
  texto: string
  cor: string
  icone: string
}
const TIPOS: Record<Referencia['tipo'], string> = { canal: 'Canal', video: 'Vídeo', arquivo: 'Arquivo local' }
// Status sempre com texto, ícone e cor (design-estudio).
const ESTADOS: Record<string, Ui> = {
  listando: { texto: 'Listando', cor: 'info', icone: mdiSync },
  pronta: { texto: 'Pronta', cor: 'grey', icone: mdiCircleOutline },
  estudando: { texto: 'Estudando', cor: 'info', icone: mdiProgressClock },
  estudada: { texto: 'Estudada', cor: 'success', icone: mdiCheckCircle },
  pendente: { texto: 'Pendente', cor: 'grey', icone: mdiCircleOutline },
  estudado: { texto: 'Estudado', cor: 'success', icone: mdiCheckCircle },
  erro: { texto: 'Erro', cor: 'error', icone: mdiAlertCircle },
}
const ui_estado = (e: string): Ui => ESTADOS[e] ?? { texto: e, cor: 'grey', icone: mdiCircleOutline }
const ui_video = ui_estado
const INTERVALO_MS = 3000

const fila = useFilaStore()
const referencias = ref<Referencia[]>([])
const carregando = ref(true)
const erro = ref<{ mensagem: string; sugestao?: string } | null>(null)
const link = ref('')
const adicionando = ref(false)
const enviando = ref(false)
const progresso_envio = ref(0)
const seletor = ref<HTMLInputElement | null>(null)
const aberta = ref<string | null>(null)
const selecao = ref<string[]>([])
const estudando = ref(false)
const excluindo = ref<Referencia | null>(null)
let relogio: ReturnType<typeof setInterval> | null = null

function mostrar_erro(e: unknown) {
  const x = e as { message?: string; sugestao?: string }
  erro.value = { mensagem: x?.message || 'Algo deu errado.', sugestao: x?.sugestao }
}

const estudados = (r: Referencia) => r.videos.filter((v) => v.selecionado && v.estado === 'estudado').length
const selecionados = (r: Referencia) => r.videos.filter((v) => v.selecionado).length
const selecao_salva = (r: Referencia) => r.videos.filter((v) => v.selecionado).map((v) => v.video_id)
const mudou = (r: Referencia) => {
  const salva = selecao_salva(r)
  return salva.length !== selecao.value.length || salva.some((id) => !selecao.value.includes(id))
}
const pode_estudar = (r: Referencia) =>
  r.estado !== 'listando' && selecao.value.length >= MIN_SELECAO && selecao.value.length <= MAX_SELECAO

function mmss(s: number): string {
  const t = Math.max(0, Math.round(s))
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')
// Só os 60 vídeos mais recentes ganham data (design D2); os demais, listados do mais recente ao mais
// antigo, são anteriores ao último datado.
function data_video(r: Referencia, v: VideoReferencia): string {
  if (v.publicado_em) return data(v.publicado_em)
  const datas = r.videos.map((x) => x.publicado_em).filter((x): x is string => !!x).sort()
  return datas.length ? `antes de ${data(datas[0])}` : '—'
}

// % do job `estudar_video` do vídeo (referência `video:<ref>:<video>` na fila), quando executando.
function job_video(r: Referencia, v: VideoReferencia) {
  return fila.jobs.find((j) => j.referencia === `video:${r.id}:${v.video_id}` && j.status === 'executando')
}
function pct_video(r: Referencia, v: VideoReferencia): string {
  const j = v.estado === 'estudando' ? job_video(r, v) : undefined
  return j && typeof j.progresso === 'number' ? ` ${Math.round(j.progresso)}%` : ''
}
function progresso_ref(r: Referencia): number {
  const sel = r.videos.filter((v) => v.selecionado)
  if (sel.length === 0) return 0
  const soma = sel.reduce((t, v) => t + (v.estado === 'estudado' ? 100 : (job_video(r, v)?.progresso ?? 0)), 0)
  return soma / sel.length
}

function guardar(r: Referencia) {
  const i = referencias.value.findIndex((x) => x.id === r.id)
  const sem_mudanca = aberta.value === r.id && i !== -1 && !mudou(referencias.value[i])
  if (i === -1) referencias.value.unshift(r)
  else referencias.value.splice(i, 1, r)
  // Seleção não editada acompanha o servidor (ex.: pré-seleção ao terminar a listagem).
  if (sem_mudanca) selecao.value = selecao_salva(r)
}

async function carregar() {
  try {
    referencias.value = await listar_referencias()
  } catch (e) {
    mostrar_erro(e)
  } finally {
    carregando.value = false
  }
}

async function atualizar_em_andamento() {
  const ativas = referencias.value.filter((r) => r.estado === 'listando' || r.estado === 'estudando')
  for (const r of ativas) {
    try {
      guardar(await obter_referencia(r.id))
    } catch {
      /* a próxima volta tenta de novo */
    }
  }
}

async function adicionar() {
  const url = link.value.trim()
  if (!url || adicionando.value) return
  adicionando.value = true
  erro.value = null
  try {
    const nova = await cadastrar_referencia(url)
    guardar(nova)
    link.value = ''
    if (aberta.value !== nova.id) await alternar(nova.id)
  } catch (e) {
    mostrar_erro(e)
  } finally {
    adicionando.value = false
  }
}

async function enviar_arquivo(evento: Event) {
  const alvo = evento.target as HTMLInputElement
  const arquivo = alvo.files?.[0]
  alvo.value = ''
  if (!arquivo) return
  enviando.value = true
  progresso_envio.value = 0
  erro.value = null
  try {
    const nova = await enviar_arquivo_referencia(arquivo, (p) => (progresso_envio.value = p))
    guardar(nova)
    if (aberta.value !== nova.id) await alternar(nova.id)
  } catch (e) {
    mostrar_erro(e)
  } finally {
    enviando.value = false
  }
}

// A referência aberta sobrevive ao recarregar a página (Ctrl+R).
const CHAVE_ABERTA = 'gangoy.referencias.aberta'
function lembrar_aberta(id: string | null) {
  try {
    if (id) localStorage.setItem(CHAVE_ABERTA, id)
    else localStorage.removeItem(CHAVE_ABERTA)
  } catch {
    // armazenamento indisponível: só não lembra
  }
}
function aberta_salva(): string | null {
  try {
    return localStorage.getItem(CHAVE_ABERTA)
  } catch {
    return null
  }
}

async function alternar(id: string) {
  if (aberta.value === id) {
    aberta.value = null
    lembrar_aberta(null)
    return
  }
  aberta.value = id
  lembrar_aberta(id)
  const atual = referencias.value.find((r) => r.id === id)
  if (atual) selecao.value = selecao_salva(atual)
  try {
    const r = await obter_referencia(id)
    guardar(r)
    if (aberta.value === id) selecao.value = selecao_salva(r)
  } catch (e) {
    mostrar_erro(e)
  }
}

function marcar(video_id: string, marcado: unknown) {
  const sem = selecao.value.filter((x) => x !== video_id)
  selecao.value = marcado ? [...sem, video_id] : sem
}

// Salva a seleção (PUT) só se mudou e depois enfileira o estudo.
async function estudar(r: Referencia) {
  if (estudando.value || !pode_estudar(r)) return
  estudando.value = true
  erro.value = null
  try {
    if (mudou(r)) guardar(await definir_selecao_referencia(r.id, [...selecao.value]))
    await estudar_referencia(r.id)
    guardar(await obter_referencia(r.id))
  } catch (e) {
    mostrar_erro(e)
  } finally {
    estudando.value = false
  }
}

async function excluir() {
  const alvo = excluindo.value
  excluindo.value = null
  if (!alvo) return
  try {
    await excluir_referencia(alvo.id)
    referencias.value = referencias.value.filter((r) => r.id !== alvo.id)
    if (aberta.value === alvo.id) {
      aberta.value = null
      lembrar_aberta(null)
    }
  } catch (e) {
    mostrar_erro(e)
  }
}

onMounted(async () => {
  await carregar()
  // Reabre a última aberta; com uma referência só, abre ela.
  const salva = aberta_salva()
  const alvo = referencias.value.find((r) => r.id === salva) ?? (referencias.value.length === 1 ? referencias.value[0] : null)
  if (alvo) await alternar(alvo.id)
  relogio = setInterval(() => void atualizar_em_andamento(), INTERVALO_MS)
})
onBeforeUnmount(() => {
  if (relogio) clearInterval(relogio)
})
</script>
