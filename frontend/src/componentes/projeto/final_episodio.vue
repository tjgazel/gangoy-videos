<script setup lang="ts">
// Seção "Vídeo final do episódio": o que a etapa Montagem faz, mas para UM episódio — linha do tempo das
// cenas dele, "Exportar episódio" com o progresso do job, a recusa por arquivos faltantes, o player
// (preload="none"), o aviso de desatualizado, os arquivos .srt/.vtt/.m4a e "Abrir pasta" (só no Electron).
// Emite `exportado` quando o job de exportação conclui, para a página recarregar.
import { computed, onMounted, ref, watch } from 'vue'
import { mdiAlert, mdiDownload, mdiFolderOpen } from '@mdi/js'
import { ErroApi, exportar_mp4, obter_montagem, url_midia, type EpisodioApi, type EstadoMontagem } from '../../api'
import { useFilaStore, type JobFila } from '../../stores/fila'
import { useProjetoAtualStore } from '../../stores/projeto_atual'
import ProgressoJob from '../base/progresso_job.vue'
import MontagemTimeline from '../montagem/montagem_timeline.vue'

const props = defineProps<{ projeto_id: string; episodio: EpisodioApi; multi: boolean }>()
const emit = defineEmits<{ exportado: [] }>()

const fila = useFilaStore()
// voz-exclusiva-personagem · 5.1 · Sem voz para algum personagem, a exportação responde 409: botão desativado.
const projeto_atual = useProjetoAtualStore()
const motivo_sem_voz = computed(() => {
  const nomes = projeto_atual.personagens_sem_voz ?? []
  return nomes.length ? `Falta voz para: ${nomes.join(', ')}` : undefined
})
const montagem = ref<EstadoMontagem | null>(null)
const enfileirando = ref(false)
const erro = ref<{ mensagem: string; sugestao: string | null; problemas: string[] } | null>(null)
const erro_abrir = ref<string | null>(null)

const ep = computed(() => montagem.value?.episodios.find((e) => e.numero === props.episodio.numero) ?? null)

// Cenas do episódio: fatia da lista geral pela contagem `cenas` dos episódios anteriores.
const cenas = computed(() => {
  const m = montagem.value
  if (!m) return []
  if (!props.multi) return m.cenas
  const antes = m.episodios.filter((e) => e.numero < props.episodio.numero).reduce((s, e) => s + e.cenas, 0)
  return m.cenas.slice(antes, antes + (ep.value?.cenas ?? props.episodio.cenas))
})

const nome_video = computed(() => (props.multi ? `video_final_ep${props.episodio.numero}.mp4` : 'video_final.mp4'))
const existe = computed(() => ep.value?.final.existe ?? montagem.value?.final.presente ?? props.episodio.final.existe)
const desatualizado = computed(() => ep.value?.final.desatualizado ?? props.episodio.final.desatualizado)
const duracao_s = computed(() => ep.value?.duracao_s ?? props.episodio.duracao_s)

function nome_de(url: string): string {
  return decodeURIComponent(/\/api\/midia\/[^/]+\/([^?]+)/.exec(url)?.[1] ?? url.split('/').pop() ?? '')
}
const arquivo_video = computed(() => (ep.value?.final.url ? nome_de(ep.value.final.url) : nome_video.value))
const src_video = computed(() => url_midia(props.projeto_id, arquivo_video.value, montagem.value?.final.criado_em))

const arquivos = computed(() => {
  const arq = ep.value?.final.arquivos ?? (props.multi ? undefined : montagem.value?.final.arquivos)
  const lista = [
    { testid: 'arquivo-srt', rotulo: 'Legenda (.srt)', url: arq?.legenda_srt },
    { testid: 'arquivo-vtt', rotulo: 'Legenda (.vtt)', url: arq?.legenda_vtt },
    { testid: 'arquivo-audio', rotulo: 'Áudio (.m4a)', url: arq?.audio },
  ]
  return lista.flatMap((i) => {
    if (!i.url) return []
    const arquivo = nome_de(i.url)
    return [{ testid: i.testid, rotulo: i.rotulo, url: url_midia(props.projeto_id, arquivo), arquivo }]
  })
})

// Caminho absoluto do vídeo: a pasta do `final.caminho` do projeto + o nome do arquivo do episódio.
const caminho = computed(() => {
  const base = montagem.value?.final.caminho
  if (!base) return null
  const i = Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\'))
  return i < 0 ? arquivo_video.value : `${base.slice(0, i + 1)}${arquivo_video.value}`
})
const pode_abrir = computed(() => typeof window.gangoy?.abrir_pasta === 'function')

const referencia = computed(() => (props.multi ? `export:${props.projeto_id}:ep_${props.episodio.numero}` : `export:${props.projeto_id}:final`))
const job = computed<JobFila | undefined>(() => {
  let achado: JobFila | undefined
  for (const j of fila.jobs) {
    if (j.referencia === referencia.value && (!achado || (j.criado_em ?? 0) >= (achado.criado_em ?? 0))) achado = j
  }
  return achado
})
const exportando = computed(() => enfileirando.value || job.value?.status === 'pendente' || job.value?.status === 'executando')

async function carregar(): Promise<void> {
  try {
    montagem.value = await obter_montagem(props.projeto_id)
  } catch {
    // sem montagem: a seção segue com os dados do episódio; o próximo carregamento corrige
  }
}
onMounted(carregar)

watch(
  () => job.value?.status,
  (status, anterior) => {
    if (status === 'concluido' && anterior !== 'concluido') {
      void carregar()
      emit('exportado')
    }
  },
)

// `cena_2` + "sem video.mp4" vira "Cena 2 — sem video.mp4".
function linha_problema(p: { campo: string; mensagem: string }): string {
  const m = /^cena_(\d+)$/.exec(p.campo)
  return m ? `Cena ${m[1]} — ${p.mensagem}` : `${p.campo} — ${p.mensagem}`
}

async function exportar(): Promise<void> {
  erro.value = null
  enfileirando.value = true
  try {
    if (props.multi) await exportar_mp4(props.projeto_id, props.episodio.numero)
    else await exportar_mp4(props.projeto_id)
  } catch (e: unknown) {
    if (e instanceof ErroApi) {
      erro.value = { mensagem: e.message, sugestao: e.sugestao ?? null, problemas: (e.problemas ?? []).map(linha_problema) }
    } else {
      erro.value = { mensagem: e instanceof Error ? e.message : 'Falha ao exportar o vídeo final.', sugestao: null, problemas: [] }
    }
  } finally {
    enfileirando.value = false
  }
}

function cancelar(): void {
  if (!job.value) return
  fila.cancelar(job.value.id).catch((e: unknown) => {
    erro.value = { mensagem: e instanceof Error ? e.message : 'Não foi possível cancelar a exportação.', sugestao: null, problemas: [] }
  })
}

async function abrir_pasta(): Promise<void> {
  erro_abrir.value = null
  if (!caminho.value) return
  const r = await window.gangoy?.abrir_pasta?.(caminho.value)
  if (r && !r.ok) erro_abrir.value = r.erro ?? 'Não foi possível abrir a pasta.'
}
</script>

<template>
  <section data-testid="final-episodio">
    <h3 class="text-subtitle-1 font-weight-medium mb-3">Vídeo final do episódio</h3>

    <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-3" closable data-testid="alerta-erro-export" @click:close="erro = null">
      <div class="font-weight-medium">{{ erro.mensagem }}</div>
      <ul v-if="erro.problemas.length" class="text-body-2 mt-1 ps-4" data-testid="problemas-export">
        <li v-for="p in erro.problemas" :key="p">{{ p }}</li>
      </ul>
      <div v-if="erro.sugestao" class="text-body-2 mt-1">{{ erro.sugestao }}</div>
    </v-alert>

    <MontagemTimeline v-if="cenas.length" class="mb-3" :cenas="cenas" />

    <div class="d-flex align-center ga-3 flex-wrap mb-3">
      <span class="text-body-2 text-medium-emphasis">{{ Math.round(duracao_s) }} s</span>
      <v-spacer />
      <span :title="motivo_sem_voz">
        <v-btn
          color="primary"
          size="small"
          :loading="exportando"
          :disabled="exportando || !!motivo_sem_voz"
          data-testid="btn-exportar-episodio"
          @click="exportar"
        >
          <v-icon :icon="mdiDownload" size="18" class="me-2" />
          {{ existe ? 'Exportar episódio de novo' : 'Exportar episódio' }}
        </v-btn>
      </span>
    </div>

    <ProgressoJob v-if="job && job.status !== 'concluido'" class="mb-3" :job="job" @cancelar="cancelar" />

    <div v-if="existe" data-testid="final-episodio-video">
      <v-alert v-if="desatualizado" :icon="mdiAlert" type="warning" variant="tonal" density="compact" class="mb-3" data-testid="aviso-desatualizado">
        Vídeo final desatualizado — exporte de novo (há cenas alteradas depois da última exportação).
      </v-alert>
      <video :src="src_video" controls preload="none" style="width: 100%; max-height: 360px" />
      <div class="d-flex align-center ga-3 flex-wrap mt-2">
        <a v-for="a in arquivos" :key="a.testid" :href="a.url" :download="a.arquivo" class="text-body-2" :data-testid="a.testid">{{ a.rotulo }}</a>
        <v-spacer />
        <v-btn v-if="pode_abrir" variant="tonal" size="small" data-testid="btn-abrir-pasta" @click="abrir_pasta">
          <v-icon :icon="mdiFolderOpen" size="18" class="me-2" />
          Abrir pasta
        </v-btn>
      </div>
      <p v-if="erro_abrir" class="text-body-2 text-error mt-2" data-testid="erro-abrir-pasta">{{ erro_abrir }}</p>
    </div>
  </section>
</template>
