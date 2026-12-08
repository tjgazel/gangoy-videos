<script setup lang="ts">
// Aba Vídeos: só os episódios com vídeo final existente. Cada cartão traz o player, o aviso de final
// desatualizado, os nomes dos arquivos ao lado (.srt, .vtt, .m4a), o link para o episódio e, no Electron,
// "Abrir pasta". O nome do final segue a etapa Montagem: `video_final_ep<n>` (vários episódios) ou `video_final`.
import { computed, onMounted, ref } from 'vue'
import { mdiAlert, mdiFolderOpen } from '@mdi/js'
import { listar_episodios, obter_montagem, url_midia, type EpisodioApi } from '../../api'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

const projeto_atual = useProjetoAtualStore()
const episodios = ref<EpisodioApi[]>([])
const carregado = ref(false)
const erro_abrir = ref<string | null>(null)

const com_final = computed(() => episodios.value.filter((e) => e.final.existe))
const por_episodio = computed(() => episodios.value.length > 1)
const pode_abrir = computed(() => typeof window.gangoy?.abrir_pasta === 'function')

function base_arquivo(n: number): string {
  return por_episodio.value ? `video_final_ep${n}` : 'video_final'
}

async function carregar(): Promise<void> {
  const id = projeto_atual.id
  if (!id) return
  try {
    const r = await listar_episodios(id)
    if (projeto_atual.id === id) episodios.value = r.episodios
  } catch {
    // sem listagem: a aba fica no estado vazio
  } finally {
    carregado.value = true
  }
}
onMounted(carregar)

async function abrir_pasta(n: number): Promise<void> {
  erro_abrir.value = null
  const id = projeto_atual.id
  if (!id) return
  try {
    const caminho = (await obter_montagem(id)).final.caminho
    if (!caminho) throw new Error('sem caminho')
    const dir = caminho.replace(/[^\\/]*$/, '')
    const r = await window.gangoy?.abrir_pasta?.(`${dir}${base_arquivo(n)}.mp4`)
    if (r && !r.ok) erro_abrir.value = r.erro ?? 'Não foi possível abrir a pasta.'
  } catch {
    erro_abrir.value = 'Não foi possível abrir a pasta.'
  }
}
</script>

<template>
  <section data-testid="aba-videos">
    <p v-if="carregado && !com_final.length" class="text-body-1 text-medium-emphasis" data-testid="videos-vazio">
      Nenhum vídeo final ainda. O vídeo de cada episódio é exportado na tela do episódio.
    </p>
    <div v-else class="grade-videos">
      <v-card v-for="e in com_final" :key="e.numero" variant="outlined" :data-testid="`video-ep-${e.numero}`">
        <v-card-title class="text-subtitle-1">Episódio {{ e.numero }} · {{ e.titulo }}</v-card-title>
        <v-card-text>
          <v-alert
            v-if="e.final.desatualizado"
            :icon="mdiAlert"
            type="warning"
            variant="tonal"
            density="compact"
            class="mb-3"
            data-testid="aviso-desatualizado"
          >
            Desatualizado: exporte de novo na tela do episódio
          </v-alert>
          <video
            controls
            preload="none"
            style="width: 100%"
            :src="url_midia(projeto_atual.id ?? '', `${base_arquivo(e.numero)}.mp4`)"
          />
          <div class="d-flex flex-wrap ga-3 mt-2 text-body-2 mono" data-testid="arquivos-ao-lado">
            <span>{{ base_arquivo(e.numero) }}.srt</span>
            <span>{{ base_arquivo(e.numero) }}.vtt</span>
            <span>{{ base_arquivo(e.numero) }}.m4a</span>
          </div>
          <div class="d-flex flex-wrap ga-2 mt-3">
            <v-btn variant="tonal" size="small" :to="`/projetos/${projeto_atual.id}/episodios/${e.numero}`" data-testid="link-abrir-episodio">
              Abrir episódio
            </v-btn>
            <v-btn v-if="pode_abrir" variant="tonal" size="small" data-testid="btn-abrir-pasta" @click="abrir_pasta(e.numero)">
              <v-icon :icon="mdiFolderOpen" size="18" class="me-2" />
              Abrir pasta
            </v-btn>
          </div>
        </v-card-text>
      </v-card>
    </div>
    <p v-if="erro_abrir" class="text-body-2 text-error mt-2" data-testid="erro-abrir-pasta">{{ erro_abrir }}</p>
  </section>
</template>

<style scoped>
.grade-videos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
  gap: 16px;
}
</style>
