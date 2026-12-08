<script setup lang="ts">
// Mídia de uma cena no card de edição: vídeo (ou imagem), player da voz, selos de "desatualizado"
// e, com job da cena na fila, o progresso ou o erro. Só apresenta; quem gera é o card.
import { computed, ref } from 'vue'
import { mdiPause, mdiPlay } from '@mdi/js'
import { url_midia, type EstadoRender, type EstadoVoz, type PreviaCena } from '../../api'
import { useFilaStore, type JobFila } from '../../stores/fila'
import { legenda_no_tempo } from './legenda'
import ProgressoJob from '../base/progresso_job.vue'

type TipoJob = 'voz' | 'imagem' | 'video'

const props = defineProps<{
  projeto_id: string
  ordem: number
  estado_render?: EstadoRender['cenas'][number] | null
  estado_voz?: EstadoVoz['cenas'][number] | null
  voz_usada?: string | null
  audio_exigido?: boolean
  previa?: PreviaCena | null
  fala?: string | null
}>()

// Prévia combinada: vídeo (ou imagem) + áudio da voz tocando juntos, com a legenda por cima.
const el_video = ref<HTMLVideoElement | null>(null)
const el_audio = ref<HTMLAudioElement | null>(null)
const tocando = ref(false)
const tempo = ref(0)
const tem_audio = computed(() => !!props.previa?.audio_url)
const legenda_atual = computed(() => {
  const p = props.previa
  if (!p) return ''
  if (!tem_audio.value || !p.legendas.length) return props.fala ?? ''
  return legenda_no_tempo(p.legendas, tempo.value)
})
function ao_tempo(origem: 'audio' | 'video') {
  const el = origem === 'audio' ? el_audio.value : el_video.value
  if (el && (origem === 'audio') === tem_audio.value) tempo.value = el.currentTime
}
function alternar() {
  const v = el_video.value
  const a = el_audio.value
  if (tocando.value) {
    v?.pause()
    a?.pause()
    tocando.value = false
    return
  }
  if (v && a) v.currentTime = a.currentTime
  void v?.play()
  void a?.play()
  tocando.value = true
}
function ao_terminar() {
  tocando.value = false
}

const fila = useFilaStore()
const TIPOS: TipoJob[] = ['voz', 'imagem', 'video']
const ROTULO_GERANDO: Record<TipoJob, string> = { voz: 'Gerando voz', imagem: 'Gerando imagem', video: 'Gerando vídeo' }

const referencia = (tipo: TipoJob) => `${tipo}:${props.projeto_id}:cena_${props.ordem}`
const jobs_ativos = computed(() =>
  TIPOS.flatMap((tipo) => {
    const j = fila.jobs.find(
      (x) => x.referencia === referencia(tipo) && (x.status === 'pendente' || x.status === 'executando'),
    )
    return j ? [{ tipo, job: j as JobFila }] : []
  }),
)
const job_erro = computed(() => {
  const com_erro = fila.jobs.filter((x) => x.status === 'erro' && TIPOS.some((t) => x.referencia === referencia(t)))
  return com_erro.length ? com_erro[com_erro.length - 1] : null
})

const url_imagem = computed(() =>
  props.estado_render?.imagem
    ? url_midia(props.projeto_id, `cena_${props.ordem}/imagem.png`, props.estado_render.imagem_atualizada_em)
    : null,
)
// O contrato traz a URL pronta do vídeo (já com `?v=<mtime>` e sem token): refaz com url_midia.
const url_video = computed(() => {
  const v = props.estado_render?.video_url
  if (!props.estado_render?.video || !v) return null
  const versao = /[?&]v=([^&]+)/.exec(v)?.[1] ?? null
  return url_midia(props.projeto_id, `cena_${props.ordem}/video.mp4`, versao)
})
const url_audio = computed(() =>
  props.estado_voz?.audio
    ? url_midia(props.projeto_id, `cena_${props.ordem}/audio.wav`, props.estado_voz.atualizado_em)
    : null,
)
</script>

<template>
  <div data-testid="midia-cena">
    <div v-if="previa" class="position-relative" style="aspect-ratio: 16 / 9; background: #000" data-testid="previa-cena">
      <video
        v-if="previa.video_url"
        ref="el_video"
        :src="previa.video_url"
        :poster="previa.imagem_url ?? undefined"
        :muted="tem_audio"
        preload="none"
        style="width: 100%; height: 100%; object-fit: contain"
        data-testid="previa-video"
        @timeupdate="ao_tempo('video')"
        @ended="ao_terminar"
      />
      <img
        v-else-if="previa.imagem_url"
        :src="previa.imagem_url"
        alt="Imagem da cena"
        style="width: 100%; height: 100%; object-fit: contain"
        data-testid="previa-imagem"
      />
      <audio
        v-if="previa.audio_url"
        ref="el_audio"
        :src="previa.audio_url"
        preload="none"
        style="display: none"
        data-testid="previa-audio"
        @timeupdate="ao_tempo('audio')"
        @ended="ao_terminar"
      />
      <div
        v-if="legenda_atual"
        class="position-absolute text-white text-center px-2 py-1 rounded"
        style="left: 8%; right: 8%; bottom: 8%; background: rgba(0, 0, 0, 0.6); white-space: pre-line"
        data-testid="legenda-cena"
      >{{ legenda_atual }}</div>
      <v-btn
        :icon="tocando ? mdiPause : mdiPlay"
        size="small"
        class="position-absolute"
        style="top: 8px; right: 8px"
        :aria-label="tocando ? 'Pausar' : 'Tocar'"
        data-testid="play-cena"
        @click="alternar"
      />
    </div>
    <video
      v-else-if="url_video"
      :src="url_video"
      :poster="url_imagem ?? undefined"
      controls
      preload="none"
      style="width: 100%; aspect-ratio: 16 / 9; background: #000"
      data-testid="midia-video"
    />
    <img
      v-else-if="url_imagem"
      :src="url_imagem"
      alt="Imagem da cena"
      style="width: 100%; aspect-ratio: 16 / 9; object-fit: cover"
      data-testid="midia-imagem"
    />
    <div
      v-else
      class="d-flex align-center justify-center text-medium-emphasis bg-surface-variant rounded"
      style="aspect-ratio: 16 / 9"
      data-testid="midia-vazio"
    >
      Sem imagem
    </div>

    <!-- Com a prévia, o player acima já toca a voz e o selo único do card mostra o estado: o bloco
         antigo (voz à parte, selos por tipo, progresso e erro) fica só para quem não passa a prévia. -->
    <template v-if="!previa">
    <div class="mt-2" data-testid="midia-voz">
      <div v-if="url_audio" data-testid="midia-audio">
        <audio :src="url_audio" controls preload="none" style="width: 100%" />
        <span v-if="voz_usada" class="text-caption text-medium-emphasis">Voz: {{ voz_usada }}</span>
      </div>
      <span v-else-if="!audio_exigido" class="text-caption text-medium-emphasis">Sem fala</span>
      <span v-else class="text-caption text-medium-emphasis">Sem voz</span>
    </div>

    <div class="d-flex flex-wrap ga-2 mt-2">
      <v-chip v-if="estado_voz?.desatualizada" size="small" color="warning" data-testid="selo-voz-desatualizada">
        Voz desatualizada
      </v-chip>
      <v-chip v-if="estado_render?.imagem_desatualizada" size="small" color="warning" data-testid="selo-imagem-desatualizada">
        Imagem desatualizada
      </v-chip>
      <v-chip v-if="estado_render?.video_desatualizado" size="small" color="warning" data-testid="selo-video-desatualizado">
        Vídeo desatualizado
      </v-chip>
    </div>

    <div v-for="a in jobs_ativos" :key="a.tipo" class="mt-2" :data-testid="`midia-gerando-${a.tipo}`">
      <v-chip size="small" color="info">{{ ROTULO_GERANDO[a.tipo] }}</v-chip>
      <progresso-job :job="a.job" compacto @cancelar="fila.cancelar(a.job.id)" />
    </div>
    <div v-if="job_erro" class="mt-2" data-testid="midia-erro">
      <v-chip size="small" color="error">Erro</v-chip>
      <span v-if="job_erro.mensagem" class="text-caption text-error ml-2">{{ job_erro.mensagem }}</span>
    </div>
    </template>
  </div>
</template>
