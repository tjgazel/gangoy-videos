<script setup lang="ts">
// episodio-editavel 4.4 · "Pedir à IA" numa cena: escolhe fala ou imagem, descreve a mudança, acompanha
// o job na fila e mostra "Antes" e "Depois"; a ficha do personagem só é corrigida se o usuário marcar.
import { computed, ref, watch } from 'vue'
import {
  atualizar_personagem,
  descartar_sugestao,
  editar_cena,
  obter_sugestao,
  renderizar_cena,
  reescrever_cena,
  type AlvoReescrita,
  type Cena,
  type SugestaoCena,
} from '../../api'
import { useFilaStore } from '../../stores/fila'

const props = defineProps<{ projeto_id: string; ordem: number | null; cena: Cena | null }>()
const emit = defineEmits<{ fechar: []; aplicado: [] }>()

const fila = useFilaStore()

const alvo = ref<AlvoReescrita>('fala')
const instrucao = ref('')
const job_id = ref<string | null>(null)
const referencia = ref<string | null>(null)
const sugestao = ref<SugestaoCena | null>(null)
const corrigir_ficha = ref(false)
const ocupado = ref(false)
const erro = ref<{ mensagem: string; sugestao: string | null } | null>(null)

const aberto = computed(() => props.ordem !== null)
const job = computed(() =>
  fila.jobs.find((j) => (job_id.value !== null && j.id === job_id.value) || (referencia.value !== null && j.referencia === referencia.value)),
)
const aguardando = computed(() => job_id.value !== null && (!job.value || ['pendente', 'executando'].includes(job.value.status)))
const antes = computed(() => {
  const s = sugestao.value
  if (!s) return ''
  if (s.antes !== null) return s.antes
  return (s.alvo === 'fala' ? props.cena?.texto_fala : props.cena?.prompt_visual) ?? ''
})
const depois = computed(() => (sugestao.value?.alvo === 'fala' ? sugestao.value.texto_fala : sugestao.value?.prompt_visual) ?? '')
// Imagem: o lado em português, para o usuário ler; o inglês é o que vai para a IA.
const eh_imagem = computed(() => sugestao.value?.alvo === 'imagem')
const antes_pt = computed(() => (eh_imagem.value ? (props.cena?.prompt_visual_pt ?? '') : ''))
const depois_pt = computed(() => (eh_imagem.value ? (sugestao.value?.prompt_visual_pt ?? '') : ''))

function registrar_erro(e: unknown, padrao: string): void {
  const dica = (e as { sugestao?: string } | null)?.sugestao
  erro.value = { mensagem: e instanceof Error ? e.message : padrao, sugestao: dica ?? null }
}

function zerar(): void {
  instrucao.value = ''
  job_id.value = null
  referencia.value = null
  sugestao.value = null
  corrigir_ficha.value = false
  erro.value = null
}

async function carregar_sugestao(): Promise<void> {
  if (props.ordem === null) return
  const ordem = props.ordem
  const alvo_atual = alvo.value
  try {
    const s = await obter_sugestao(props.projeto_id, ordem, alvo_atual)
    if (ordem !== props.ordem || alvo_atual !== alvo.value) return
    sugestao.value = s
    corrigir_ficha.value = false
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao carregar a sugestão.')
  }
}

// Ao abrir (ordem não nula) e ao trocar o alvo, mostra a sugestão já guardada, se houver.
watch(
  () => props.ordem,
  (ordem) => {
    if (ordem === null) return
    zerar()
    alvo.value = 'fala'
    void carregar_sugestao()
  },
  { immediate: true },
)
watch(alvo, () => {
  job_id.value = null
  referencia.value = null
  sugestao.value = null
  erro.value = null
  void carregar_sugestao()
})

// Acompanha o job pelo status na fila.
watch(
  () => job.value?.status,
  (status) => {
    if (!job_id.value && !referencia.value) return
    if (status === 'concluido') void carregar_sugestao()
    else if (status === 'erro' || status === 'interrompido') {
      erro.value = { mensagem: job.value?.mensagem ?? 'A IA não conseguiu reescrever.', sugestao: job.value?.sugestao ?? null }
      job_id.value = null
    }
  },
)

async function pedir(): Promise<void> {
  if (props.ordem === null || !instrucao.value.trim()) return
  erro.value = null
  ocupado.value = true
  try {
    const { jobs } = await reescrever_cena(props.projeto_id, props.ordem, alvo.value, instrucao.value.trim())
    job_id.value = jobs[0]?.id ?? null
    referencia.value = jobs[0]?.referencia ?? null
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao pedir à IA.')
  } finally {
    ocupado.value = false
  }
}

async function usar(): Promise<void> {
  const s = sugestao.value
  if (props.ordem === null || !s) return
  erro.value = null
  ocupado.value = true
  try {
    if (s.alvo === 'fala') {
      await editar_cena(props.projeto_id, props.ordem, { texto_fala: s.texto_fala })
    } else {
      await editar_cena(props.projeto_id, props.ordem, {
        prompt_visual: s.prompt_visual,
        ...(s.prompt_visual_pt ? { prompt_visual_pt: s.prompt_visual_pt } : {}),
      })
      if (s.ficha && corrigir_ficha.value) {
        await atualizar_personagem(s.ficha.personagem_id, {
          descricao_visual: s.ficha.descricao_visual,
          ...(s.ficha.descricao_visual_en ? { descricao_visual_en: s.ficha.descricao_visual_en } : {}),
        })
      }
      await renderizar_cena(props.projeto_id, props.ordem)
    }
    await descartar_sugestao(props.projeto_id, props.ordem, s.alvo)
    emit('aplicado')
    emit('fechar')
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao aplicar a sugestão.')
  } finally {
    ocupado.value = false
  }
}

async function descartar(): Promise<void> {
  if (props.ordem === null || !sugestao.value) return
  ocupado.value = true
  try {
    await descartar_sugestao(props.projeto_id, props.ordem, sugestao.value.alvo)
    sugestao.value = null
    corrigir_ficha.value = false
    instrucao.value = ''
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao descartar a sugestão.')
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="aberto" max-width="640" @update:model-value="!$event && emit('fechar')">
    <v-card data-testid="dialogo-pedir-ia">
      <v-card-title>Pedir à IA · cena {{ ordem }}</v-card-title>
      <v-card-text>
        <v-btn-toggle v-model="alvo" mandatory color="primary" density="comfortable" class="mb-4" :disabled="aguardando || ocupado">
          <v-btn value="fala" data-testid="alvo-fala">Fala</v-btn>
          <v-btn value="imagem" data-testid="alvo-imagem">Imagem</v-btn>
        </v-btn-toggle>

        <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-3" data-testid="alerta-erro-pedir-ia">
          <div class="font-weight-medium">{{ erro.mensagem }}</div>
          <div v-if="erro.sugestao" class="text-body-2 mt-1">{{ erro.sugestao }}</div>
        </v-alert>

        <div v-if="aguardando" data-testid="progresso-pedir-ia">
          <div class="text-body-2 mb-2">A IA está reescrevendo…</div>
          <v-progress-linear indeterminate color="primary" />
        </div>

        <div v-else-if="sugestao" data-testid="sugestao-pedir-ia">
          <template v-if="eh_imagem">
            <v-row dense>
              <v-col cols="12" sm="6">
                <div class="text-caption text-medium-emphasis">Antes · Português</div>
                <p class="mb-3" data-testid="texto-antes-pt">{{ antes_pt || '(sem texto em português)' }}</p>
                <div class="text-caption text-medium-emphasis">Depois · Português</div>
                <p class="mb-3 font-weight-medium" data-testid="texto-depois-pt">{{ depois_pt || '(sem texto em português)' }}</p>
              </v-col>
              <v-col cols="12" sm="6">
                <div class="text-caption text-medium-emphasis">Antes · Inglês (vai para a IA)</div>
                <p class="mb-3" data-testid="texto-antes">{{ antes }}</p>
                <div class="text-caption text-medium-emphasis">Depois · Inglês (vai para a IA)</div>
                <p class="mb-3 font-weight-medium" data-testid="texto-depois">{{ depois }}</p>
              </v-col>
            </v-row>
          </template>
          <template v-else>
            <div class="text-caption text-medium-emphasis">Antes</div>
            <p class="mb-3" data-testid="texto-antes">{{ antes }}</p>
            <div class="text-caption text-medium-emphasis">Depois</div>
            <p class="mb-3 font-weight-medium" data-testid="texto-depois">{{ depois }}</p>
          </template>
          <template v-if="sugestao.ficha">
            <div class="text-caption text-medium-emphasis">Ficha nova de {{ sugestao.ficha.nome }}</div>
            <p class="mb-1" data-testid="ficha-nova">{{ sugestao.ficha.descricao_visual }}</p>
            <v-checkbox
              v-model="corrigir_ficha"
              :label="`Corrigir também a ficha de ${sugestao.ficha.nome}`"
              density="compact"
              hide-details
              data-testid="caixa-ficha"
            />
          </template>
        </div>

        <v-textarea
          v-else
          v-model="instrucao"
          label="O que mudar?"
          counter="1000"
          maxlength="1000"
          rows="3"
          auto-grow
          variant="outlined"
          data-testid="campo-instrucao"
        />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" data-testid="btn-fechar-pedir-ia" @click="emit('fechar')">Fechar</v-btn>
        <template v-if="sugestao && !aguardando">
          <v-btn variant="text" :disabled="ocupado" data-testid="btn-descartar" @click="descartar">Descartar</v-btn>
          <v-btn color="primary" variant="flat" :loading="ocupado" data-testid="btn-usar" @click="usar">Usar</v-btn>
        </template>
        <v-btn
          v-else-if="!aguardando"
          color="primary"
          variant="flat"
          :loading="ocupado"
          :disabled="!instrucao.trim() || ocupado"
          data-testid="btn-pedir"
          @click="pedir"
        >
          Pedir
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
