<script setup lang="ts">
// Card de edição de uma cena: campos editáveis, chips de estado das mídias e ações.
// Salvar, gerar e pedir_ia sobem por emit; só a tradução dos pares PT/EN chama a API aqui (tarefa 4.3).
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { gerar_midia_cena, traduzir_campo, type Cena, type CenaEdicao, type EstadoRender, type EstadoVoz, type PreviaCena } from '../../api'
import { useFilaStore } from '../../stores/fila'
import { useProjetoAtualStore } from '../../stores/projeto_atual'
import AvancadoCena from './avancado_cena.vue'
import AvisoPronuncia from './aviso_pronuncia.vue'
import MidiaCena from './midia_cena.vue'

type CamposCena = CenaEdicao & { prompt_movimento?: string | null; prompt_movimento_pt?: string | null }

export type EstadoMidia = 'pronta' | 'pendente' | 'desatualizada' | 'gerando' | 'sem_fala'
export type TipoGeracao = 'voz' | 'imagem' | 'video'

const props = defineProps<{
  cena: Cena
  falantes: string[]
  imagem_url: string | null
  estado: { voz: EstadoMidia; imagem: EstadoMidia; video: EstadoMidia }
  salvando?: boolean
  // Mídia da cena (opcionais): sem elas o card não mostra o bloco de mídia.
  estado_render_cena?: EstadoRender['cenas'][number] | null
  estado_voz_cena?: EstadoVoz['cenas'][number] | null
  voz_usada?: string | null
  audio_exigido?: boolean
  previa?: PreviaCena | null
  // Selo único: erro e progresso vêm da página (jobs da cena); a faixa de duração, do projeto.
  erro?: string | null
  progresso?: number | null
  duracao_min?: number
  duracao_max?: number
}>()
const emit = defineEmits<{
  salvar: [campos: CamposCena]
  gerar: [tipo: TipoGeracao]
  pedir_ia: []
}>()

const fala = ref('')
const falante = ref('narrador')
const prompt = ref('')
const prompt_pt = ref('')
const movimento = ref('')
const movimento_pt = ref('')
const duracao = ref(4)

function sincronizar() {
  fala.value = props.cena.texto_fala ?? ''
  falante.value = props.cena.falante || 'narrador'
  prompt.value = props.cena.prompt_visual ?? ''
  prompt_pt.value = props.cena.prompt_visual_pt ?? ''
  movimento.value = props.cena.prompt_movimento ?? ''
  movimento_pt.value = props.cena.prompt_movimento_pt ?? ''
  duracao.value = props.cena.duracao_s
}
// Só os campos editáveis re-sincronizam: o resto da cena (estado, seed) não apaga as edições.
watch(
  () => JSON.stringify([
      props.cena.texto_fala,
      props.cena.falante,
      props.cena.prompt_visual,
      props.cena.prompt_visual_pt,
      props.cena.prompt_movimento,
      props.cena.prompt_movimento_pt,
      props.cena.duracao_s,
    ]),
  sincronizar,
  { immediate: true },
)

const opcoes_duracao = computed(() => {
  const min = props.duracao_min ?? 3
  const max = props.duracao_max ?? 6
  const base = Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i)
  return base.includes(props.cena.duracao_s) ? base : [...base, props.cena.duracao_s].sort((a, b) => a - b)
})
const opcoes_falante = computed(() =>
  props.falantes.includes(falante.value) ? props.falantes : [...props.falantes, falante.value],
)

const vazio_para_null = (t: string): string | null => (t.trim() === '' ? null : t)

const campos_alterados = computed<CamposCena>(() => {
  const c: CamposCena = {}
  // O banco guarda "sem fala" como '' ou NULL: normaliza os dois lados antes de comparar.
  if (vazio_para_null(fala.value) !== vazio_para_null(props.cena.texto_fala ?? '')) c.texto_fala = vazio_para_null(fala.value)
  if (falante.value !== (props.cena.falante || 'narrador')) c.falante = falante.value
  if (vazio_para_null(prompt.value) !== vazio_para_null(props.cena.prompt_visual ?? '')) c.prompt_visual = vazio_para_null(prompt.value)
  if (vazio_para_null(prompt_pt.value) !== vazio_para_null(props.cena.prompt_visual_pt ?? '')) c.prompt_visual_pt = vazio_para_null(prompt_pt.value)
  if (vazio_para_null(movimento.value) !== vazio_para_null(props.cena.prompt_movimento ?? '')) c.prompt_movimento = vazio_para_null(movimento.value)
  if (vazio_para_null(movimento_pt.value) !== vazio_para_null(props.cena.prompt_movimento_pt ?? '')) c.prompt_movimento_pt = vazio_para_null(movimento_pt.value)
  if (duracao.value !== props.cena.duracao_s) c.duracao_s = duracao.value
  return c
})
const tem_alteracoes = computed(() => Object.keys(campos_alterados.value).length > 0)

// Selo único da cena: erro > gerando > desatualizada > falta gerar > pronta.
type Selo = 'erro' | 'gerando' | 'desatualizada' | 'falta' | 'pronta'
const selo = computed<Selo>(() => {
  const todos = Object.values(props.estado)
  if (props.erro) return 'erro'
  if (todos.includes('gerando')) return 'gerando'
  if (todos.includes('desatualizada')) return 'desatualizada'
  if (todos.includes('pendente')) return 'falta'
  return 'pronta'
})
const COR_SELO: Record<Selo, string> = {
  erro: 'error', gerando: 'info', desatualizada: 'warning', falta: 'default', pronta: 'success',
}
const rotulo_selo = computed(() => {
  if (selo.value === 'erro') return `Erro: ${props.erro}`
  if (selo.value === 'gerando') return props.progresso != null ? `Gerando ${Math.round(props.progresso)}%` : 'Gerando…'
  return { desatualizada: 'Desatualizada', falta: 'Falta gerar', pronta: 'Pronta' }[selo.value]
})

// voz-exclusiva-personagem · 5.1 · Sem voz para algum personagem, voz, vídeo e mídia da cena ficam
// bloqueados (409 no backend); a imagem continua liberada.
const projeto_atual = useProjetoAtualStore()
const motivo_sem_voz = computed(() => {
  const nomes = projeto_atual.personagens_sem_voz ?? []
  return nomes.length ? `Falta voz para: ${nomes.join(', ')}` : undefined
})
const voz_bloqueada = computed(
  () => props.estado.voz === 'sem_fala' || props.estado.voz === 'gerando' || tem_alteracoes.value || !!motivo_sem_voz.value,
)
// Gerar com edições não salvas usaria o texto/prompt antigo do banco: salve antes.
const imagem_bloqueada = computed(() => props.estado.imagem === 'gerando' || tem_alteracoes.value)
const video_bloqueado = computed(
  () =>
    props.estado.imagem !== 'pronta' || props.estado.video === 'gerando' || tem_alteracoes.value || !!motivo_sem_voz.value,
)

// Tradução (4.3): o job `traducao:<projeto>:cena:<ordem>:<campo>` aparece na fila; enquanto estiver
// pendente/executando (ou o POST em andamento) o par fica "traduzindo". Ao terminar, recarrega a cena.
type CampoTraducao = 'visual' | 'movimento'
const fila = useFilaStore()
const enviando = ref<Record<CampoTraducao, boolean>>({ visual: false, movimento: false })
const prefixo_traducao = () => `traducao:${props.cena.projeto_id}:cena:${props.cena.ordem}:`
const job_ativo = (campo: CampoTraducao) =>
  fila.jobs.some((j) => j.referencia === prefixo_traducao() + campo && (j.status === 'pendente' || j.status === 'executando'))
const traduzindo = (campo: CampoTraducao) => enviando.value[campo] || job_ativo(campo)
const desligar = fila.observar((job, anterior) => {
  if (!job.referencia?.startsWith(prefixo_traducao())) return
  if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) {
    void useProjetoAtualStore().recarregar()
  }
})
onBeforeUnmount(desligar)

async function traduzir(campo: CampoTraducao, direcao: 'pt_en' | 'en_pt') {
  if (traduzindo(campo)) return
  enviando.value[campo] = true
  try {
    const { jobs } = await traduzir_campo(props.cena.projeto_id, { alvo: 'cena', chave: props.cena.ordem, campo, direcao })
    for (const j of jobs ?? []) fila.aplicar(j as never)
  } catch {
    // Falha de rede ou validação: o par volta ao normal e o usuário pode tentar de novo.
  } finally {
    enviando.value[campo] = false
  }
}

// Gerar cena (2.5): enfileira o que falta; com tudo em dia vira "Gerar de novo" e pede confirmação.
const confirmando = ref(false)
const gerando_cena = ref(false)
const gerar_cena_bloqueado = computed(
  () => tem_alteracoes.value || selo.value === 'gerando' || gerando_cena.value || !!motivo_sem_voz.value,
)
const rotulo_gerar_cena = computed(() =>
  tem_alteracoes.value ? 'Salve para gerar' : selo.value === 'pronta' ? 'Gerar de novo' : 'Gerar cena',
)
function pedir_gerar_cena() {
  if (selo.value === 'pronta') confirmando.value = true
  else void gerar_cena()
}
async function gerar_cena(refazer?: boolean) {
  confirmando.value = false
  gerando_cena.value = true
  try {
    const { jobs } = await gerar_midia_cena(props.cena.projeto_id, props.cena.ordem, refazer)
    for (const j of jobs ?? []) fila.aplicar(j as never)
  } catch {
    // Falha de rede ou validação: o botão volta ao normal e o usuário pode tentar de novo.
  } finally {
    gerando_cena.value = false
  }
}

function salvar() {
  if (tem_alteracoes.value) emit('salvar', { ...campos_alterados.value })
}

defineExpose({ tem_alteracoes })
</script>

<template>
  <v-card variant="outlined" class="mb-3" :data-testid="`card-cena-${cena.ordem}`">
    <v-card-title class="text-subtitle-1">Cena {{ cena.ordem }}</v-card-title>
    <v-card-text>
      <v-row>
        <!-- Empilhado: o card fica numa grade de ~360 px, e o breakpoint `md` mede a janela, não o card. -->
        <v-col cols="12">
          <midia-cena
            v-if="estado_render_cena || estado_voz_cena"
            :projeto_id="cena.projeto_id"
            :ordem="cena.ordem"
            :estado_render="estado_render_cena"
            :estado_voz="estado_voz_cena"
            :voz_usada="voz_usada"
            :audio_exigido="audio_exigido"
            :previa="previa"
            :fala="fala"
          />
          <v-img v-else-if="imagem_url" :src="imagem_url" aspect-ratio="16/9" cover rounded data-testid="cena-imagem" />
          <div
            v-else
            class="d-flex align-center justify-center text-medium-emphasis bg-surface-variant rounded"
            style="aspect-ratio: 16 / 9"
            data-testid="cena-sem-imagem"
          >
            Sem imagem
          </div>
          <v-chip class="mt-2" size="small" :color="COR_SELO[selo]" data-testid="estado-cena">{{ rotulo_selo }}</v-chip>
          <aviso-pronuncia :cena="cena" />
        </v-col>
        <v-col cols="12">
          <v-textarea
            v-model="fala"
            label="Fala (legenda)"
            counter="600"
            rows="2"
            auto-grow
            variant="outlined"
            data-testid="campo-fala"
          />
          <v-select
            v-model="falante"
            :items="opcoes_falante"
            label="Falante"
            variant="outlined"
            density="comfortable"
            data-testid="campo-falante"
          />
          <avancado-cena
            v-model:prompt_pt="prompt_pt"
            v-model:prompt="prompt"
            v-model:movimento_pt="movimento_pt"
            v-model:movimento="movimento"
            v-model:duracao="duracao"
            :ordem="cena.ordem"
            :pt_visual_salvo="cena.prompt_visual_pt ?? null"
            :en_visual_salvo="cena.prompt_visual ?? null"
            :pt_mov_salvo="cena.prompt_movimento_pt ?? null"
            :en_mov_salvo="cena.prompt_movimento ?? null"
            :desatualizada_visual="cena.traducao_desatualizada?.visual ?? false"
            :desatualizada_movimento="cena.traducao_desatualizada?.movimento ?? false"
            :traduzindo_visual="traduzindo('visual')"
            :traduzindo_movimento="traduzindo('movimento')"
            :opcoes_duracao="opcoes_duracao"
            :voz_bloqueada="voz_bloqueada"
            :imagem_bloqueada="imagem_bloqueada"
            :video_bloqueado="video_bloqueado"
            :motivo_sem_voz="motivo_sem_voz"
            @traduzir="traduzir"
            @gerar="emit('gerar', $event)"
          />
        </v-col>
      </v-row>
    </v-card-text>
    <v-card-actions class="flex-wrap ga-2">
      <v-btn
        color="primary"
        :disabled="!tem_alteracoes || salvando"
        :loading="salvando"
        data-testid="btn-salvar"
        @click="salvar"
      >
        Salvar
      </v-btn>
      <v-btn variant="tonal" data-testid="btn-pedir-ia" @click="emit('pedir_ia')">Pedir à IA</v-btn>
      <v-spacer />
      <span :title="motivo_sem_voz">
        <v-btn
          color="primary"
          variant="tonal"
          :disabled="gerar_cena_bloqueado"
          :loading="gerando_cena"
          data-testid="btn-gerar-cena"
          @click="pedir_gerar_cena"
        >
          {{ rotulo_gerar_cena }}
        </v-btn>
      </span>
    </v-card-actions>
    <v-dialog v-model="confirmando" max-width="420">
      <v-card title="Gerar de novo?">
        <v-card-text>Tudo já está em dia. Gerar de novo refaz a voz, a imagem e o vídeo desta cena.</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn data-testid="cancelar-refazer" @click="confirmando = false">Cancelar</v-btn>
          <v-btn color="primary" data-testid="confirmar-refazer" @click="gerar_cena(true)">Gerar de novo</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>
