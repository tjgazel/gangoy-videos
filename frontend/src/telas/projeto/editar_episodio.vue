<script setup lang="ts">
// Página única do episódio: cabeçalho, grade de cenas editáveis, dados (vozes, memória, concluir) e vídeo final.
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import CabecalhoEpisodio from '../../componentes/projeto/cabecalho_episodio.vue'
import CardCenaEdicao, { type TipoGeracao } from '../../componentes/projeto/card_cena_edicao.vue'
import DadosEpisodio from '../../componentes/projeto/dados_episodio.vue'
import DialogoPedirIa from '../../componentes/projeto/dialogo_pedir_ia.vue'
import FinalEpisodio from '../../componentes/projeto/final_episodio.vue'
import {
  editar_cena,
  gerar_video_cena,
  gerar_voz_cena,
  listar_episodios,
  listar_pacotes_movimento,
  listar_vozes,
  obter_previa_episodio,
  obter_estado_render,
  obter_estado_voz,
  renderizar_cena,
  uso_vozes,
  url_midia,
  type CenaEdicao,
  type EpisodioApi,
  type EstadoRender,
  type EstadoVoz,
  type PreviaCena,
  type UsoVoz,
  type Voz,
} from '../../api'
import { valor_do_modo } from '../../modo_video'
import { useProjetoAtualStore } from '../../stores/projeto_atual'
import { useFilaStore } from '../../stores/fila'
import { erro_e_progresso_da_cena, estado_da_cena, faixa_duracao_modo } from './estado_episodio'
import { progresso_midia } from './kanban'

const route = useRoute()
const projeto_atual = useProjetoAtualStore()
const fila = useFilaStore()

const id = computed(() => String(route.params.id))
const n = computed(() => Number(route.params.n))

const episodios = ref<EpisodioApi[]>([])
const voz = ref<EstadoVoz | null>(null)
const render = ref<EstadoRender | null>(null)
const previas = ref<PreviaCena[]>([])
const uso = ref<UsoVoz[]>([])
const vozes = ref<Voz[]>([])
const pacotes = ref<Array<{ id: string; estado: string }>>([])
const erro = ref<{ mensagem: string; sugestao: string | null } | null>(null)
const salvando = ref<number | null>(null)
// Ordem da cena aberta no diálogo "Pedir à IA"; nulo = fechado.
const cena_pedir_ia = ref<number | null>(null)

const episodio = computed(() => episodios.value.find((e) => e.numero === n.value) ?? null)
const cenas = computed(() =>
  projeto_atual.cenas.filter((c) => c.episodio === n.value).sort((a, b) => a.ordem - b.ordem),
)
// Filtro "Só pronúncia a revisar" (vozes-gratis 4.3): só aparece quando há cenas a revisar; se a contagem
// zerar com o filtro ligado (cenas regeradas), a lista volta a mostrar tudo em vez de ficar vazia.
const so_revisar = ref(false)
const cenas_a_revisar = computed(() => cenas.value.filter((c) => c.pronuncia_estado === 'revisar'))
const cenas_visiveis = computed(() =>
  so_revisar.value && cenas_a_revisar.value.length > 0 ? cenas_a_revisar.value : cenas.value,
)
const falantes = computed(() => ['narrador', ...projeto_atual.personagens.map((p) => p.nome)])
const estados = computed(() =>
  Object.fromEntries(
    cenas.value.map((c) => [c.ordem, estado_da_cena(c, voz.value, render.value, projeto_atual.cenas_jobs[c.ordem])]),
  ),
)

const faixa = computed(() => faixa_duracao_modo(projeto_atual.projeto?.modo_video))
function previa_da(ordem: number): PreviaCena | null {
  return previas.value.find((p) => p.ordem === ordem) ?? null
}
function selo_da(ordem: number) {
  return erro_e_progresso_da_cena(projeto_atual.cenas_jobs[ordem])
}

const anterior_concluido = computed(() => episodios.value.find((e) => e.numero === n.value - 1)?.concluido ?? false)
const seguinte_tem_cenas = computed(() => (episodios.value.find((e) => e.numero === n.value + 1)?.cenas ?? 0) > 0)

// Mesma regra da etapa Render: Ken Burns não precisa de pesos; em movimento, o pacote tem de estar instalado.
const pesos_video_ok = computed(() => {
  const modo = valor_do_modo(projeto_atual.projeto?.modo_video, projeto_atual.projeto?.modelo_movimento)
  return modo === 'ken_burns' || pacotes.value.find((p) => p.id === modo)?.estado === 'instalado'
})

const progresso = computed(() => {
  const base = progresso_midia(cenas.value, render.value, voz.value)
  const videos = cenas.value.filter((c) => {
    const r = render.value?.cenas.find((x) => x.ordem === c.ordem)
    return !!r && r.video && !r.video_desatualizado
  }).length
  return { ...base, cenas: cenas.value.length, videos_prontos: videos }
})

function estado_render_cena(ordem: number) {
  return render.value?.cenas.find((x) => x.ordem === ordem) ?? null
}
function estado_voz_cena(ordem: number) {
  return voz.value?.cenas.find((x) => x.ordem === ordem) ?? null
}
// Voz que dublou a cena: a do dono (narrador ou personagem) no uso de vozes do projeto.
function voz_usada(falante: string | null | undefined): string | null {
  const nome = (falante ?? '').trim()
  const dono = !nome || nome === 'narrador' ? 'narrador' : nome
  const voz_id = uso.value.find((u) => u.dono === dono || u.nome === dono)?.voz ?? null
  // Mostra o nome amigável da voz ("Pm Alex"); sem a lista, fica o id.
  return voz_id ? (vozes.value.find((v) => v.id === voz_id)?.nome ?? voz_id) : null
}
// Mesma regra do backend (montagem.audio_exigido): fala (ou descrição) não vazia exige áudio.
function audio_exigido(texto_fala: string | null | undefined, descricao: string): boolean {
  return (texto_fala ?? descricao).trim() !== ''
}

// Mesma URL das etapas (url_midia + versão por mtime); sem imagem, sem URL.
function imagem_url(ordem: number): string | null {
  const c = estado_render_cena(ordem)
  return c?.imagem ? url_midia(id.value, `cena_${ordem}/imagem.png`, c.imagem_atualizada_em) : null
}

function registrar_erro(e: unknown, padrao: string): void {
  const sugestao = (e as { sugestao?: string } | null)?.sugestao
  erro.value = { mensagem: e instanceof Error ? e.message : padrao, sugestao: sugestao ?? null }
}

async function carregar_estados(): Promise<void> {
  const alvo = id.value
  const ep = n.value
  const [v, r, e, u, p, lv, pv] = await Promise.allSettled([
    obter_estado_voz(alvo),
    obter_estado_render(alvo),
    listar_episodios(alvo),
    uso_vozes(alvo),
    listar_pacotes_movimento(),
    vozes.value.length > 0 ? Promise.resolve(vozes.value) : listar_vozes(),
    obter_previa_episodio(alvo, ep),
  ])
  if (alvo !== id.value) return
  if (lv.status === 'fulfilled') vozes.value = lv.value
  if (v.status === 'fulfilled') voz.value = v.value
  if (r.status === 'fulfilled') render.value = r.value
  if (e.status === 'fulfilled') episodios.value = e.value.episodios
  if (u.status === 'fulfilled') uso.value = u.value
  if (p.status === 'fulfilled') pacotes.value = p.value
  if (pv.status === 'fulfilled' && ep === n.value) previas.value = pv.value.cenas
}

async function recarregar_tudo(): Promise<void> {
  await projeto_atual.recarregar()
  await carregar_estados()
}
onMounted(carregar_estados)
// Troca de episódio (setas do cabeçalho): recarrega tudo do novo `:n`.
watch(n, () => void recarregar_tudo())

// Recarrega os estados quando um job do projeto muda de status (mesmo padrão do roteiro).
const assinatura_jobs = computed(() =>
  fila.jobs
    .filter((j) => j.referencia?.includes(`:${id.value}:`))
    .map((j) => `${j.id}=${j.status}`)
    .join('|'),
)
watch(assinatura_jobs, (atual, anterior) => {
  if (atual !== anterior) void carregar_estados()
})

async function salvar(ordem: number, campos: CenaEdicao): Promise<void> {
  erro.value = null
  salvando.value = ordem
  try {
    await editar_cena(id.value, ordem, campos)
    await recarregar_tudo()
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao salvar a cena.')
  } finally {
    salvando.value = null
  }
}

async function gerar(ordem: number, tipo: TipoGeracao): Promise<void> {
  erro.value = null
  try {
    if (tipo === 'voz') await gerar_voz_cena(id.value, ordem)
    else if (tipo === 'imagem') await renderizar_cena(id.value, ordem)
    else await gerar_video_cena(id.value, ordem)
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao enfileirar a geração.')
  }
}
</script>

<template>
  <v-container fluid data-testid="editar-episodio">
    <template v-if="episodio">
      <cabecalho-episodio
        :projeto_id="id"
        :episodio="episodio"
        :total_episodios="episodios.length"
        :anterior_concluido="anterior_concluido"
        :progresso="progresso"
        :pesos_video_ok="pesos_video_ok"
      />

      <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="my-4" data-testid="alerta-erro-episodio">
        <div class="font-weight-medium">{{ erro.mensagem }}</div>
        <div v-if="erro.sugestao" class="text-body-2 mt-1">{{ erro.sugestao }}</div>
      </v-alert>

      <v-switch
        v-if="cenas_a_revisar.length > 0"
        v-model="so_revisar"
        color="warning"
        density="compact"
        hide-details
        class="mt-4"
        :label="`Só pronúncia a revisar (${cenas_a_revisar.length})`"
        data-testid="filtro-pronuncia"
      />
      <div
        v-if="cenas.length > 0"
        class="my-4"
        style="display: grid; grid-template-columns: repeat(auto-fill, minmax(440px, 1fr)); gap: 16px"
        data-testid="grade-cenas"
      >
        <card-cena-edicao
          v-for="c in cenas_visiveis"
          :key="c.ordem"
          :cena="c"
          :falantes="falantes"
          :imagem_url="imagem_url(c.ordem)"
          :estado="estados[c.ordem]"
          :salvando="salvando === c.ordem"
          :estado_render_cena="estado_render_cena(c.ordem)"
          :estado_voz_cena="estado_voz_cena(c.ordem)"
          :voz_usada="voz_usada(c.falante)"
          :audio_exigido="audio_exigido(c.texto_fala, c.descricao)"
          :previa="previa_da(c.ordem)"
          :erro="selo_da(c.ordem).erro"
          :progresso="selo_da(c.ordem).progresso"
          :duracao_min="faixa.min"
          :duracao_max="faixa.max"
          @salvar="salvar(c.ordem, $event)"
          @gerar="gerar(c.ordem, $event)"
          @pedir_ia="cena_pedir_ia = c.ordem"
        />
      </div>

      <dados-episodio
        :projeto_id="id"
        :episodio="episodio"
        :cenas_do_ep="cenas"
        :seguinte_tem_cenas="seguinte_tem_cenas"
        @alterado="recarregar_tudo"
      />
      <final-episodio :projeto_id="id" :episodio="episodio" :multi="episodios.length > 1" @exportado="recarregar_tudo" />
    </template>

    <dialogo-pedir-ia
      :projeto_id="id"
      :ordem="cena_pedir_ia"
      :cena="cenas.find((c) => c.ordem === cena_pedir_ia) ?? null"
      @fechar="cena_pedir_ia = null"
      @aplicado="recarregar_tudo"
    />
  </v-container>
</template>
