<script setup lang="ts">
// Player do episódio: toca as cenas em sequência (vídeo mudo ou imagem + voz + legenda).
// Avança quando o áudio termina; sem áudio, quando o vídeo termina; sem os dois, pelo timer de `duracao_s`.
// Cena sem vídeo e sem imagem vira uma tela escura "Cena N ainda não gerada" pela duração da cena.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mdiPause, mdiPlay, mdiSkipNext, mdiSkipPrevious } from '@mdi/js'
import { obter_previa_episodio, type PreviaCena } from '../../api'
import { legenda_no_tempo } from './legenda'

const props = defineProps<{ projeto_id: string; n: number }>()
const emit = defineEmits<{ (e: 'fechar'): void }>()

const cenas = ref<PreviaCena[]>([])
const carregando = ref(true)
const erro = ref<string | null>(null)
const indice = ref(0)
const tocando = ref(true)
const tempo = ref(0)
const el_video = ref<HTMLVideoElement | null>(null)
const el_audio = ref<HTMLAudioElement | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

const total = computed(() => cenas.value.length)
const cena = computed<PreviaCena | null>(() => cenas.value[indice.value] ?? null)
const sem_midia = computed(() => !!cena.value && !cena.value.video_url && !cena.value.imagem_url)
const legenda_atual = computed(() => (cena.value ? legenda_no_tempo(cena.value.legendas, tempo.value) : ''))

function limpar_timer(): void {
  if (timer) clearTimeout(timer)
  timer = null
}

function ir_para(i: number): void {
  if (i < 0 || i >= total.value) return
  indice.value = i
}

function seguinte(): void {
  if (indice.value + 1 < total.value) ir_para(indice.value + 1)
  else {
    tocando.value = false
    limpar_timer()
  }
}

// Programa o timer de `duracao_s` quando não há áudio nem vídeo que avisem o fim da cena.
function armar_timer(): void {
  limpar_timer()
  const c = cena.value
  if (!tocando.value || !c || c.audio_url || c.video_url) return
  timer = setTimeout(seguinte, Math.max(0, c.duracao_s) * 1000)
}

// Dá play no vídeo e no áudio; se o navegador recusar (autoplay bloqueado), o botão volta a "Tocar".
function tocar_midias(): void {
  for (const el of [el_video.value, el_audio.value]) {
    const promessa = el?.play?.()
    if (promessa && typeof promessa.catch === 'function') {
      promessa.catch(() => {
        tocando.value = false
        limpar_timer()
      })
    }
  }
}

async function iniciar_cena(): Promise<void> {
  tempo.value = 0
  await nextTick()
  if (tocando.value) tocar_midias()
  armar_timer()
}

function alternar(): void {
  tocando.value = !tocando.value
  if (tocando.value) {
    tocar_midias()
    armar_timer()
  } else {
    el_video.value?.pause?.()
    el_audio.value?.pause?.()
    limpar_timer()
  }
}

function ao_tempo(): void {
  const el = cena.value?.audio_url ? el_audio.value : el_video.value
  if (el) tempo.value = el.currentTime
}

// O vídeo só decide o fim da cena quando não há áudio.
function video_terminou(): void {
  if (!cena.value?.audio_url) seguinte()
}

watch(indice, () => void iniciar_cena())

onMounted(async () => {
  try {
    cenas.value = (await obter_previa_episodio(props.projeto_id, props.n)).cenas
  } catch (e: unknown) {
    erro.value = e instanceof Error && e.message ? e.message : 'Falha ao carregar a prévia do episódio.'
  } finally {
    carregando.value = false
  }
  // Só depois de sair do "carregando" o vídeo e o áudio da cena 1 existem na tela para receber o play.
  if (cenas.value.length) await iniciar_cena()
})
onBeforeUnmount(limpar_timer)
</script>

<template>
  <div class="d-flex flex-column bg-black" style="height: 100%" data-testid="player-episodio">
    <div class="position-relative flex-grow-1 d-flex align-center justify-center" style="min-height: 0">
      <v-progress-circular v-if="carregando" indeterminate />
      <p v-else-if="erro" class="text-error" data-testid="player-erro">{{ erro }}</p>
      <p v-else-if="!cena" class="text-white" data-testid="player-vazio">Episódio sem cenas.</p>
      <template v-else>
        <div
          v-if="sem_midia"
          class="d-flex align-center justify-center text-white w-100 h-100"
          data-testid="player-nao-gerada"
        >
          Cena {{ cena.ordem }} ainda não gerada
        </div>
        <video
          v-else-if="cena.video_url"
          :key="`v${indice}`"
          ref="el_video"
          :src="cena.video_url"
          :poster="cena.imagem_url ?? undefined"
          muted
          style="width: 100%; height: 100%; object-fit: contain"
          data-testid="player-video"
          @timeupdate="ao_tempo"
          @ended="video_terminou"
        />
        <img
          v-else
          :src="cena.imagem_url ?? undefined"
          alt="Imagem da cena"
          style="width: 100%; height: 100%; object-fit: contain"
          data-testid="player-imagem"
        />
        <audio
          v-if="cena.audio_url"
          :key="`a${indice}`"
          ref="el_audio"
          :src="cena.audio_url"
          style="display: none"
          data-testid="player-audio"
          @timeupdate="ao_tempo"
          @ended="seguinte"
        />
        <div
          v-if="legenda_atual"
          class="position-absolute text-white text-center px-2 py-1 rounded"
          style="left: 8%; right: 8%; bottom: 8%; background: rgba(0, 0, 0, 0.6); white-space: pre-line"
          data-testid="player-legenda"
        >{{ legenda_atual }}</div>
      </template>
    </div>

    <div class="d-flex align-center justify-center ga-2 pa-2 bg-surface">
      <v-btn :icon="mdiSkipPrevious" variant="text" aria-label="Cena anterior" :disabled="indice <= 0" data-testid="player-anterior" @click="ir_para(indice - 1)" />
      <v-btn
        :icon="tocando ? mdiPause : mdiPlay"
        variant="text"
        :aria-label="tocando ? 'Pausar' : 'Tocar'"
        data-testid="player-play"
        @click="alternar"
      />
      <v-btn :icon="mdiSkipNext" variant="text" aria-label="Cena seguinte" :disabled="indice + 1 >= total" data-testid="player-seguinte" @click="ir_para(indice + 1)" />
      <span class="text-body-2" data-testid="player-posicao">Cena {{ total ? indice + 1 : 0 }} de {{ total }}</span>
      <v-spacer />
      <v-btn variant="text" data-testid="player-fechar" @click="emit('fechar')">Fechar</v-btn>
    </div>
  </div>
</template>
