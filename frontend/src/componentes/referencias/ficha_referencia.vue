<!-- estudar-referencias · 4.2 · Ficha do canal e fichas dos vídeos estudados (spec estudo-referencias —
     "Tela Referências"). Os quadros vêm de GET /api/referencias/:id/quadros/:video/:arquivo, com o token
     de sessão em `?t=` porque <img> não manda header. Sem ficha nenhuma, nada renderiza. -->
<template>
  <div v-if="referencia.ficha_canal || videos_com_ficha.length">
    <v-card v-if="referencia.ficha_canal" variant="tonal" class="pa-3 mb-3" data-testid="ficha-canal">
      <div class="text-subtitle-1 font-weight-medium mb-2">Ficha do canal</div>
      <div class="d-flex flex-wrap ga-4 mb-3 text-body-2">
        <span><strong>Duração média:</strong> {{ mmss(referencia.ficha_canal.medias.duracao_s) }}</span>
        <span><strong>Cortes/min:</strong> {{ num(referencia.ficha_canal.medias.cortes_por_minuto) }}</span>
        <span><strong>Palavras/min:</strong> {{ opcional(referencia.ficha_canal.medias.palavras_por_minuto) }}</span>
        <span><strong>LUFS:</strong> {{ opcional(referencia.ficha_canal.medias.lufs) }}</span>
      </div>
      <div v-for="lista in listas_canal" :key="lista.titulo" class="mb-2">
        <div class="text-body-2 font-weight-medium">{{ lista.titulo }}</div>
        <ul class="ml-5 text-body-2">
          <li v-for="(item, i) in lista.itens" :key="i">{{ item }}</li>
        </ul>
      </div>
    </v-card>

    <v-expansion-panels v-if="videos_com_ficha.length" multiple variant="accordion">
      <v-expansion-panel v-for="v in videos_com_ficha" :key="v.id" :title="v.titulo" eager data-testid="ficha-video">
        <v-expansion-panel-text>
          <div class="text-body-2 font-weight-medium mb-1">Medidos</div>
          <div class="d-flex flex-wrap ga-4 mb-3 text-body-2">
            <span><strong>Duração:</strong> {{ mmss(v.ficha!.medidos.duracao_s) }}</span>
            <span><strong>Planos:</strong> {{ v.ficha!.medidos.planos }}</span>
            <span><strong>Plano médio:</strong> {{ num(v.ficha!.medidos.duracao_media_plano_s) }} s</span>
            <span><strong>Cortes/min:</strong> {{ num(v.ficha!.medidos.cortes_por_minuto) }}</span>
            <span><strong>Palavras/min:</strong> {{ palavras(v.ficha!) }}</span>
            <span><strong>Idioma:</strong> {{ v.ficha!.medidos.idioma ?? '—' }}</span>
            <span><strong>LUFS:</strong> {{ opcional(v.ficha!.medidos.lufs) }}</span>
            <span><strong>Silêncio:</strong> {{ pct(v.ficha!.medidos.silencio_percentual) }}</span>
            <span><strong>Trilha:</strong> {{ pct(v.ficha!.medidos.trilha_percentual) }}</span>
          </div>

          <div class="text-body-2 font-weight-medium mb-1">Descritos</div>
          <dl class="text-body-2 mb-3">
            <div v-for="d in descritos(v.ficha!)" :key="d.rotulo"><strong>{{ d.rotulo }}:</strong> {{ d.valor }}</div>
          </dl>

          <div class="text-body-2 font-weight-medium">Lições</div>
          <ol class="ml-5 text-body-2 mb-3">
            <li v-for="(l, i) in v.ficha!.licoes" :key="i">{{ l }}</li>
          </ol>

          <v-alert type="info" variant="tonal" density="compact" title="Como reproduzir no gangoy" class="mb-3">
            {{ v.ficha!.como_reproduzir }}
          </v-alert>

          <div v-if="v.ficha!.quadros.length" class="d-flex flex-wrap ga-2">
            <button
              v-for="(q, i) in v.ficha!.quadros"
              :key="q"
              type="button"
              class="quadro"
              data-testid="quadro-ficha"
              @click="ampliado = { src: url_quadro(v, q), alt: alt_quadro(v, i) }"
            >
              <img :src="url_quadro(v, q)" :alt="alt_quadro(v, i)" loading="lazy" width="160" />
            </button>
          </div>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>

    <v-dialog :model-value="ampliado !== null" max-width="960" @update:model-value="ampliado = null">
      <v-card v-if="ampliado">
        <img :src="ampliado.src" :alt="ampliado.alt" style="width: 100%" data-testid="quadro-ampliado" />
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="ampliado = null">Fechar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FichaVideo, MarcoFicha, Referencia, VideoReferencia } from '@compartilhado/contratos/referencias'
import { API_BASE, obter_token } from '../../config'

const props = defineProps<{ referencia: Referencia }>()

const ampliado = ref<{ src: string; alt: string } | null>(null)

const videos_com_ficha = computed(() => props.referencia.videos.filter((v) => v.ficha !== null))

const listas_canal = computed(() => {
  const f = props.referencia.ficha_canal
  if (!f) return []
  return [
    { titulo: 'Padrão', itens: f.padrao },
    { titulo: 'Variações', itens: f.variacoes },
    { titulo: 'Lições', itens: f.licoes },
  ].filter((l) => l.itens.length)
})

function mmss(s: number): string {
  const t = Math.max(0, Math.round(s))
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
const num = (n: number) => Number(n.toFixed(1)).toLocaleString('pt-BR')
const opcional = (n: number | null) => (n === null ? 'não medido' : num(n))
const pct = (n: number | null) => (n === null ? 'não medido' : `${num(n)}%`)
const palavras = (f: FichaVideo) =>
  !f.fala_medida || f.medidos.palavras_por_minuto === null ? 'fala não medida' : num(f.medidos.palavras_por_minuto)
const marco = (m: MarcoFicha | null) => (m ? `${mmss(m.tempo_s)} — ${m.texto}` : '—')
const sim_nao = (b: boolean | null) => (b === null ? 'indefinido' : b ? 'sim' : 'não')

function descritos(f: FichaVideo): { rotulo: string; valor: string }[] {
  const d = f.descritos
  return [
    { rotulo: 'Estilo visual', valor: d.estilo_visual },
    { rotulo: 'Personagem fixo', valor: sim_nao(d.personagem_fixo) },
    { rotulo: 'Texto na tela', valor: d.texto_na_tela },
    { rotulo: 'Paleta', valor: d.paleta },
    { rotulo: 'Estrutura', valor: d.estrutura },
    { rotulo: 'Gancho', valor: marco(d.gancho) },
    { rotulo: 'Primeira virada', valor: marco(d.primeira_virada) },
    { rotulo: 'Tom', valor: d.tom },
    { rotulo: 'Transições', valor: d.transicoes },
  ]
}

// Mesmo padrão de `url_api_midia` (api.ts): API_BASE + token em `?t=` quando houver.
function url_quadro(v: VideoReferencia, arquivo: string): string {
  const caminho = ['api', 'referencias', props.referencia.id, 'quadros', v.video_id, arquivo]
    .map((s, i) => (i < 2 ? s : encodeURIComponent(s)))
    .join('/')
  const token = obter_token()
  return `${API_BASE}/${caminho}${token ? `?t=${encodeURIComponent(token)}` : ''}`
}
const alt_quadro = (v: VideoReferencia, i: number) => `Quadro ${i + 1} do vídeo "${v.titulo}"`
</script>

<style scoped>
.quadro {
  padding: 0;
  border: 0;
  background: none;
  cursor: zoom-in;
  line-height: 0;
}
.quadro img {
  border-radius: 4px;
  height: auto;
}
</style>
