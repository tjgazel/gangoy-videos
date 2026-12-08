<script setup lang="ts">
// Dados de um episódio: resumo e páginas, vozes, memória (só concluído) e concluir/reabrir.
// Emite `alterado` depois de concluir, reabrir ou salvar a memória, para a página recarregar.
import { computed, onMounted, ref } from 'vue'
import MemoriaEpisodio from './memoria_episodio.vue'
import SeletorVoz from '../voz/seletor_voz.vue'
import {
  atualizar_projeto,
  atualizar_voz_personagem,
  concluir_episodio,
  listar_vozes,
  reabrir_episodio,
  uso_vozes,
  type Cena,
  type EpisodioApi,
  type UsoVoz,
  type Voz,
} from '../../api'
import { useProjetoAtualStore } from '../../stores/projeto_atual'
import { useFilaStore } from '../../stores/fila'

const props = defineProps<{
  projeto_id: string
  episodio: EpisodioApi
  cenas_do_ep: Cena[]
  seguinte_tem_cenas: boolean
}>()
const emit = defineEmits<{ alterado: [] }>()

const projeto_atual = useProjetoAtualStore()
const fila = useFilaStore()
const erro = ref<string | null>(null)

// Vozes deste episódio: um seletor por dono que fala nas cenas, com o alerta de continuidade.
const vozes = ref<Voz[]>([])
const uso = ref<UsoVoz[]>([])
const escolhidas = ref<Record<string, string>>({})

async function carregar_uso(): Promise<void> {
  const alvo = props.projeto_id
  try {
    const lista = await uso_vozes(alvo)
    if (alvo === props.projeto_id) uso.value = lista
  } catch {
    // informativo: sem o uso, os seletores ficam sem marcador e sem alerta
  }
}
onMounted(async () => {
  try {
    vozes.value = await listar_vozes()
  } catch {
    vozes.value = []
  }
  await carregar_uso()
})

const donos_voz = computed(() => {
  type Dono = { chave: string; nome: string; voz: string | null; genero?: 'feminino' | 'masculino' | null }
  const narrador: Dono = { chave: 'narrador', nome: 'Narrador', voz: projeto_atual.projeto?.voz_narrador || vozes.value[0]?.id || null }
  // No modo narrado o áudio usa sempre a voz do narrador: só ele aparece, mesmo sem cena narrada.
  if (projeto_atual.projeto?.modo_voz === 'narrado') return [narrador]
  const nomes = new Set(props.cenas_do_ep.map((c) => (c.falante ?? '').trim()))
  const lista: Dono[] = []
  if (props.cenas_do_ep.some((c) => !c.falante || c.falante === 'narrador')) lista.push(narrador)
  for (const p of projeto_atual.personagens) {
    if (nomes.has(p.nome)) lista.push({ chave: p.id, nome: p.nome, voz: p.voz ?? vozes.value[0]?.id ?? null, genero: p.genero })
  }
  return lista
})

function voz_do(dono: { chave: string; voz: string | null }): string | null {
  return escolhidas.value[dono.chave] ?? dono.voz
}

async function trocar_voz(chave: string, nova: string | null): Promise<void> {
  if (!nova) return
  erro.value = null
  escolhidas.value = { ...escolhidas.value, [chave]: nova }
  try {
    if (chave === 'narrador') {
      const p = projeto_atual.projeto
      if (!p) return
      await atualizar_projeto(props.projeto_id, {
        titulo: p.titulo,
        descricao: p.descricao,
        modelo: p.modelo,
        estilo: p.estilo,
        resolucao: p.resolucao,
        duracao_cena_s: p.duracao_cena_s,
        num_cenas: p.num_cenas,
        modo_voz: p.modo_voz,
        voz_narrador: nova,
        checkpoint: p.checkpoint,
        modo_video: p.modo_video,
        modelo_movimento: p.modelo_movimento,
        fallback_ken_burns: p.fallback_ken_burns,
        max_min_episodio: p.max_min_episodio,
      })
    } else {
      await atualizar_voz_personagem(props.projeto_id, chave, nova)
    }
    await projeto_atual.recarregar()
    await carregar_uso()
  } catch (e: unknown) {
    erro.value = e instanceof Error ? e.message : 'Falha ao salvar a voz.'
  } finally {
    const { [chave]: _descartada, ...resto } = escolhidas.value
    escolhidas.value = resto
  }
}

// Texto do que falta para concluir (null = pode concluir): exige o vídeo final existente e em dia.
const motivo_concluir = computed<string | null>(() => {
  const f = props.episodio.final
  if (!f?.existe) return 'Exporte o vídeo final do episódio na Montagem'
  if (f.desatualizado) return 'O vídeo final está desatualizado: exporte de novo'
  return null
})

const alterando = ref(false)
async function mudar_conclusao(concluir: boolean): Promise<void> {
  erro.value = null
  alterando.value = true
  try {
    if (concluir) await concluir_episodio(props.projeto_id, props.episodio.numero)
    else await reabrir_episodio(props.projeto_id, props.episodio.numero)
    emit('alterado')
  } catch (e: unknown) {
    erro.value = e instanceof Error ? e.message : concluir ? 'Falha ao concluir o episódio.' : 'Falha ao reabrir o episódio.'
  } finally {
    alterando.value = false
  }
}

// A memória está sendo escrita (job `memoria_episodio` pendente ou executando).
const escrevendo_memoria = computed(() => {
  const ref_job = `memoria:${props.projeto_id}:ep_${props.episodio.numero}`
  return fila.jobs.some((j) => j.referencia === ref_job && (j.status === 'pendente' || j.status === 'executando'))
})
</script>

<template>
  <div data-testid="dados-episodio">
    <p v-if="episodio.resumo" class="text-body-2 mb-2" data-testid="episodio-resumo">{{ episodio.resumo }}</p>
    <p v-if="episodio.paginas" class="text-body-2 text-medium-emphasis mb-2" data-testid="episodio-paginas">{{
      episodio.paginas.includes('–') ? `Páginas ${episodio.paginas}` : `Página ${episodio.paginas}`
    }}</p>

    <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-4" data-testid="erro-dados-episodio">{{ erro }}</v-alert>

    <div v-if="donos_voz.length > 0 && vozes.length > 0" class="mb-4" data-testid="vozes-episodio">
      <div class="text-subtitle-2 mb-2">Vozes deste episódio</div>
      <div class="d-flex flex-wrap ga-3">
        <seletor-voz
          v-for="d in donos_voz"
          :key="d.chave"
          :model-value="voz_do(d)"
          :items="vozes"
          :label="d.nome"
          :genero="d.chave === 'narrador' ? undefined : d.genero"
          :dono="{ chave: d.chave, nome: d.nome }"
          :uso="uso"
          :ignorar_episodio="episodio.numero"
          style="min-width: 260px; flex: 1"
          :data-testid="`voz-episodio-${d.chave}`"
          @update:model-value="(v: string | null) => trocar_voz(d.chave, v)"
        />
      </div>
    </div>

    <memoria-episodio
      v-if="episodio.concluido"
      :projeto_id="projeto_id"
      :numero="episodio.numero"
      :memoria="episodio.memoria"
      :escrevendo="escrevendo_memoria"
      @salvo="emit('alterado')"
    />

    <div class="d-flex align-center ga-3 flex-wrap mt-3">
      <v-btn
        v-if="episodio.concluido"
        variant="tonal"
        size="small"
        :loading="alterando"
        :disabled="seguinte_tem_cenas || alterando"
        data-testid="reabrir-episodio"
        @click="mudar_conclusao(false)"
      >
        Reabrir
      </v-btn>
      <template v-else>
        <span v-if="motivo_concluir" class="text-body-2 text-medium-emphasis" data-testid="motivo-concluir">{{ motivo_concluir }}</span>
        <v-btn
          variant="tonal"
          size="small"
          :loading="alterando"
          :disabled="motivo_concluir !== null || alterando"
          data-testid="concluir-episodio"
          @click="mudar_conclusao(true)"
        >
          Marcar como concluído
        </v-btn>
      </template>
    </div>
  </div>
</template>
