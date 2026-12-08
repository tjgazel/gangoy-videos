<script setup lang="ts">
// Cabeçalho do episódio: título, navegação entre episódios, resumo dos passos e geração. "Gerar episódio inteiro" é o botão principal; os botões por tipo ficam em "Avançado";
// "Assistir episódio" abre o player em tela cheia.
// Sem cenas, mostra o resumo/momentos (ou o trecho do documento) e "Gerar este episódio", que só vale
// com o episódio anterior concluído (ou o 1). O 409 `prompt_sem_ingles` vira o aviso de traduções.
// voz-provedores · 2.5 · O 422 com `resumo` (voz paga no lote) abre a confirmação de custo: confirmar
// repete o pedido com `confirmar_custo: true`; cancelar não envia nada. O cartão de custo fica no topo.
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { mdiChevronLeft, mdiChevronRight } from '@mdi/js'
import AvisoSemIngles from './aviso_sem_ingles.vue'
import PlayerEpisodio from './player_episodio.vue'
import CustoVozCartao from '../voz/custo_voz.vue'
import { gerar_episodio, gerar_pendente_episodio, type CustoVoz, type EpisodioApi } from '../../api'
import { useFilaStore } from '../../stores/fila'

type Tipo = 'voz' | 'imagem' | 'video'
interface Progresso {
  cenas: number
  voz_prontas: number
  voz_total: number
  imagens_prontas: number
  videos_prontos: number
  total: number
}

const props = defineProps<{
  projeto_id: string
  episodio: EpisodioApi
  total_episodios: number
  anterior_concluido: boolean
  progresso: Progresso
  pesos_video_ok: boolean
}>()

const router = useRouter()
const fila = useFilaStore()

const ocupado = ref(false)
const erro = ref<string | null>(null)
const sem_ingles = ref<string | null>(null)
const confirmando = ref(false)
const assistindo = ref(false)
const trecho_aberto = ref(false)
// Lote aguardando confirmação de custo (tipos pedidos e resumo do 422).
const custo_pendente = ref<{ tipos?: Tipo[]; resumo: CustoVoz } | null>(null)
const confirmando_custo = computed({
  get: () => custo_pendente.value !== null,
  set: (v: boolean) => {
    if (!v) custo_pendente.value = null
  },
})

const numero = computed(() => props.episodio.numero)
const sem_cenas = computed(() => props.episodio.cenas === 0)
const pode_gerar_este = computed(() => numero.value === 1 || props.anterior_concluido)
const estado_final = computed(() =>
  !props.episodio.final?.existe ? 'pendente' : props.episodio.final.desatualizado ? 'desatualizado' : 'pronto',
)
// Vídeo: precisa dos pesos e de alguma cena com imagem e sem vídeo.
const pode_videos = computed(
  () => props.pesos_video_ok && props.progresso.imagens_prontas > props.progresso.videos_prontos,
)

function ir(delta: number): void {
  void router.push(`/projetos/${props.projeto_id}/episodios/${numero.value + delta}`)
}

function tratar_erro(e: unknown, padrao: string): void {
  const codigo = (e as { codigo?: string } | null)?.codigo
  const msg = e instanceof Error && e.message ? e.message : padrao
  if (codigo === 'prompt_sem_ingles') sem_ingles.value = msg
  else erro.value = msg
}

async function gerar(tipos?: Tipo[], confirmar_custo = false): Promise<void> {
  erro.value = null
  sem_ingles.value = null
  custo_pendente.value = null
  ocupado.value = true
  try {
    const r = confirmar_custo
      ? await gerar_pendente_episodio(props.projeto_id, numero.value, tipos, true)
      : await gerar_pendente_episodio(props.projeto_id, numero.value, tipos)
    for (const j of r?.jobs ?? []) fila.aplicar(j as never)
  } catch (e: unknown) {
    const resumo = (e as { status?: number; resumo?: CustoVoz } | null)
    if (!confirmar_custo && resumo?.status === 422 && resumo.resumo) custo_pendente.value = { tipos, resumo: resumo.resumo }
    else tratar_erro(e, 'Falha ao gerar o episódio.')
  } finally {
    ocupado.value = false
  }
}

function confirmar_custo_lote(): void {
  const pendente = custo_pendente.value
  if (pendente) void gerar(pendente.tipos, true)
}

// "Gerar este episódio" / "Gerar de novo": reescreve as cenas pelo enredo.
async function gerar_cenas(): Promise<void> {
  confirmando.value = false
  erro.value = null
  sem_ingles.value = null
  ocupado.value = true
  try {
    const r = await gerar_episodio(props.projeto_id, numero.value)
    for (const j of r?.jobs ?? []) fila.aplicar(j as never)
  } catch (e: unknown) {
    tratar_erro(e, 'Falha ao gerar o episódio.')
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <section data-testid="cabecalho-episodio">
    <div class="d-flex align-center ga-2 flex-wrap">
      <v-btn
        :icon="mdiChevronLeft"
        variant="text"
        size="small"
        aria-label="Episódio anterior"
        :disabled="numero <= 1"
        data-testid="ep-anterior"
        @click="ir(-1)"
      />
      <h2 class="text-h6" data-testid="ep-titulo">Episódio {{ numero }} · {{ episodio.titulo }}</h2>
      <v-btn
        :icon="mdiChevronRight"
        variant="text"
        size="small"
        aria-label="Próximo episódio"
        :disabled="numero >= total_episodios"
        data-testid="ep-seguinte"
        @click="ir(1)"
      />
    </div>

    <custo-voz-cartao :projeto_id="projeto_id" class="mt-2" />

    <template v-if="!sem_cenas">
      <p class="text-body-2 text-medium-emphasis my-2" data-testid="ep-resumo-passos">
        {{ progresso.cenas }} cenas · voz {{ progresso.voz_prontas }}/{{ progresso.voz_total }} · imagem
        {{ progresso.imagens_prontas }}/{{ progresso.total }} · vídeo {{ progresso.videos_prontos }}/{{ progresso.total }}
        · vídeo final: {{ estado_final }}
      </p>
      <div class="d-flex ga-2 flex-wrap">
        <v-btn color="primary" variant="flat" size="small" :disabled="ocupado" data-testid="gerar-episodio-inteiro" @click="gerar()">
          Gerar episódio inteiro
        </v-btn>
        <v-btn variant="tonal" size="small" data-testid="assistir-episodio" @click="assistindo = true">Assistir episódio</v-btn>
        <v-btn variant="text" size="small" :disabled="ocupado" data-testid="regerar-episodio" @click="confirmando = true">
          Gerar de novo este episódio
        </v-btn>
      </div>
      <v-expansion-panels variant="accordion" class="mt-2" data-testid="avancado-painel">
        <v-expansion-panel>
          <v-expansion-panel-title data-testid="avancado">Avançado</v-expansion-panel-title>
          <v-expansion-panel-text>
            <div class="d-flex ga-2 flex-wrap">
              <v-btn variant="tonal" size="small" :disabled="ocupado" data-testid="gerar-vozes" @click="gerar(['voz'])">Gerar vozes</v-btn>
              <v-btn variant="tonal" size="small" :disabled="ocupado" data-testid="gerar-imagens" @click="gerar(['imagem'])">
                Gerar imagens
              </v-btn>
              <v-btn
                variant="tonal"
                size="small"
                :disabled="ocupado || !pode_videos"
                data-testid="gerar-videos"
                @click="gerar(['video'])"
              >
                Gerar vídeos
              </v-btn>
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </template>

    <template v-else>
      <p class="text-body-2 font-weight-medium mt-2 mb-1" data-testid="ep-sem-cenas">Episódio sem cenas</p>
      <p v-if="episodio.resumo" class="text-body-2 mb-1" data-testid="ep-resumo">{{ episodio.resumo }}</p>
      <ul v-if="episodio.momentos?.length" class="text-body-2 mb-2" data-testid="ep-momentos">
        <li v-for="(m, i) in episodio.momentos" :key="i">{{ m }}</li>
      </ul>
      <div v-else-if="episodio.texto_fonte" class="mb-2">
        <v-btn variant="text" size="small" data-testid="ep-trecho-alternar" @click="trecho_aberto = !trecho_aberto">
          {{ trecho_aberto ? 'Ocultar o trecho do documento' : 'Ver o trecho do documento' }}
        </v-btn>
        <p v-if="trecho_aberto" class="text-body-2" style="white-space: pre-wrap" data-testid="ep-trecho">{{ episodio.texto_fonte }}</p>
      </div>
      <p v-if="episodio.estado === 'andamento'" class="text-body-2" data-testid="ep-escrevendo">Escrevendo as cenas…</p>
      <template v-else-if="episodio.estado === 'erro'">
        <p v-if="episodio.motivo" class="text-body-2 text-error" data-testid="ep-motivo">{{ episodio.motivo }}</p>
        <v-btn variant="tonal" size="small" :disabled="ocupado" data-testid="regerar-episodio" @click="confirmando = true">
          Gerar de novo este episódio
        </v-btn>
      </template>
      <template v-else>
        <v-btn
          color="primary"
          variant="flat"
          size="small"
          :disabled="ocupado || !pode_gerar_este"
          data-testid="gerar-este-episodio"
          @click="gerar_cenas"
        >
          Gerar este episódio
        </v-btn>
        <span v-if="!pode_gerar_este" class="text-body-2 text-medium-emphasis ml-2" data-testid="ep-motivo-bloqueio">
          Conclua o episódio {{ numero - 1 }} antes
        </span>
      </template>
    </template>

    <aviso-sem-ingles v-if="sem_ingles" class="mt-3" :projeto_id="projeto_id" :mensagem="sem_ingles" @concluido="sem_ingles = null" />
    <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mt-3" data-testid="ep-erro">{{ erro }}</v-alert>

    <v-dialog v-model="assistindo" fullscreen>
      <player-episodio v-if="assistindo" :projeto_id="projeto_id" :n="numero" @fechar="assistindo = false" />
    </v-dialog>

    <v-dialog v-model="confirmando_custo" max-width="520">
      <v-card v-if="custo_pendente" data-testid="dialogo-custo-voz">
        <v-card-title>Gerar áudio com voz paga?</v-card-title>
        <v-card-text>
          Este lote usa vozes do ElevenLabs e consome créditos da cota mensal.
          <custo-voz-cartao :projeto_id="projeto_id" :resumo="custo_pendente.resumo" class="mt-2" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn data-testid="cancelar-custo-voz" @click="custo_pendente = null">Cancelar</v-btn>
          <v-btn color="primary" variant="flat" data-testid="confirmar-custo-voz" @click="confirmar_custo_lote">Confirmar e gerar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="confirmando" max-width="480">
      <v-card data-testid="dialogo-regerar">
        <v-card-title>Gerar de novo este episódio?</v-card-title>
        <v-card-text>As cenas deste episódio e dos seguintes serão apagadas; os episódios seguintes voltam a pendentes e perdem a conclusão.</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn data-testid="cancelar-regerar" @click="confirmando = false">Cancelar</v-btn>
          <v-btn color="primary" variant="flat" data-testid="confirmar-regerar" @click="gerar_cenas">Gerar de novo</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>
