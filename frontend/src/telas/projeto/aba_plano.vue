<script setup lang="ts">
// Aba Plano: só o plano da história (resumo geral + episódios editáveis). Acompanha o job `enredo:<id>:*`
// da fila (`job_enredo` do projeto_atual), permite salvar, aprovar (e ir para os episódios), gerar o plano
// de novo (com instrução opcional) e replanejar os próximos episódios.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { mdiRefresh } from '@mdi/js'
import ProgressoJob from '../../componentes/base/progresso_job.vue'
import PlanoRoteiro from '../../componentes/projeto/plano_roteiro.vue'
import DialogoReplanejar from '../../componentes/projeto/dialogo_replanejar.vue'
import ListaFatos from '../../componentes/projeto/lista_fatos.vue'
import {
  aprovar_plano,
  atualizar_projeto,
  extrair_fatos,
  listar_fatos,
  gerar_enredo,
  listar_episodios,
  replanejar_plano,
  salvar_plano,
  type EpisodioApi,
  type NivelResumo,
  type PlanoEdicao,
  type RespostaFatos,
} from '../../api'
import { useProjetoAtualStore } from '../../stores/projeto_atual'
import { useFilaStore } from '../../stores/fila'

const router = useRouter()
const projeto_atual = useProjetoAtualStore()
const fila = useFilaStore()

const enfileirando = ref(false)
// Falha ao enfileirar (ex.: Ollama desligado, projeto inexistente).
const erro_envio = ref<{ mensagem: string; sugestao: string | null } | null>(null)
const sugestao_padrao = 'Verifique se o Ollama está rodando e o modelo selecionado está instalado.'

const job = computed(() => projeto_atual.job_enredo)
const gerando = computed(
  () => enfileirando.value || job.value?.status === 'pendente' || job.value?.status === 'executando',
)
// Erro a mostrar: o do enfileiramento ou o do job.
const erro = computed(() => {
  if (erro_envio.value) return erro_envio.value
  if (job.value?.status === 'erro') {
    return {
      mensagem: job.value.mensagem ?? 'Falha ao gerar o enredo.',
      sugestao: job.value.sugestao ?? sugestao_padrao,
    }
  }
  if (modo_resumo.value && job_fatos.value?.status === 'erro') {
    return {
      mensagem: job_fatos.value.mensagem ?? 'Falha ao extrair os fatos do documento.',
      sugestao: job_fatos.value.sugestao ?? sugestao_padrao,
    }
  }
  return null
})

function registrar_erro(e: unknown, padrao: string): void {
  const sugestao = (e as { sugestao?: string } | null)?.sugestao
  erro_envio.value = { mensagem: e instanceof Error ? e.message : padrao, sugestao: sugestao ?? sugestao_padrao }
}

const episodios = ref<EpisodioApi[]>([])
const plano_aprovado = ref(false)
const mostrar_episodios = computed(
  () => episodios.value.length > 1 || episodios.value.some((e) => e.titulo.trim() !== ''),
)
const com_documento = computed(() => episodios.value.some((e) => !!e.paginas))

async function carregar_episodios(): Promise<void> {
  const id = projeto_atual.projeto?.id
  if (!id) return
  try {
    const r = await listar_episodios(id)
    if (projeto_atual.projeto?.id === id) {
      episodios.value = r.episodios
      plano_aprovado.value = Boolean(r.plano_aprovado)
    }
  } catch {
    // sem lista: a tela segue sem o plano
  }
}
onMounted(carregar_episodios)

// A lista acompanha os jobs `enredo:<id>:*` (qualquer mudança de status recarrega).
const assinatura_jobs = computed(() => {
  const prefixo = `enredo:${projeto_atual.projeto?.id}:`
  return fila.jobs
    .filter((j) => j.referencia?.startsWith(prefixo))
    .map((j) => `${j.id}=${j.status}`)
    .join('|')
})
watch(assinatura_jobs, (atual, anterior) => {
  if (atual !== anterior) void carregar_episodios()
})

// Job concluído: recarrega projeto, cenas, personagens e etapas.
watch(
  () => job.value?.status,
  (status, anterior) => {
    if (status === 'concluido' && anterior !== 'concluido') void projeto_atual.recarregar()
  },
)

function cancelar(): void {
  if (!job.value) return
  fila.cancelar(job.value.id).catch((e: unknown) => {
    erro_envio.value = {
      mensagem: e instanceof Error ? e.message : 'Não foi possível cancelar a geração.',
      sugestao: null,
    }
  })
}

// Replanejar: plano aprovado, sem documento, todos os episódios com cenas concluídos e nenhum job de enredo ativo.
const enredo_ativo = computed(() => {
  const prefixo = `enredo:${projeto_atual.projeto?.id}:`
  return fila.jobs.some(
    (j) => j.referencia?.startsWith(prefixo) && (j.status === 'pendente' || j.status === 'executando'),
  )
})
const pode_replanejar = computed(() => {
  const com_cenas = episodios.value.filter((e) => e.cenas > 0)
  return (
    plano_aprovado.value &&
    !com_documento.value &&
    com_cenas.length > 0 &&
    com_cenas.every((e) => e.concluido) &&
    !enredo_ativo.value &&
    !gerando.value
  )
})
const dialogo_replanejar = ref(false)
async function replanejar(instrucao_ia: string | undefined): Promise<void> {
  const id = projeto_atual.projeto?.id
  if (!id) return
  erro_envio.value = null
  enfileirando.value = true
  try {
    await replanejar_plano(id, instrucao_ia)
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao replanejar os próximos episódios.')
  } finally {
    enfileirando.value = false
  }
}

// Edições do plano_roteiro ainda não salvas (aviso ao sair e ao aprovar).
const plano_ref = ref<InstanceType<typeof PlanoRoteiro> | null>(null)
const plano_alterado = ref(false)
const salvando_plano = ref(false)
const aprovando = ref(false)
const tem_edicoes = (): boolean => plano_alterado.value || plano_ref.value?.tem_alteracoes === true

function ao_salvar(plano: PlanoEdicao): void {
  void salvar_e_atualizar(plano)
}
async function salvar_e_atualizar(plano: PlanoEdicao): Promise<boolean> {
  const id = projeto_atual.projeto?.id
  if (!id) return false
  erro_envio.value = null
  salvando_plano.value = true
  try {
    const r = await salvar_plano(id, plano)
    episodios.value = r.episodios
    plano_aprovado.value = Boolean(r.plano_aprovado)
    await projeto_atual.recarregar()
    return true
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao salvar o plano.')
    return false
  } finally {
    salvando_plano.value = false
  }
}

// Aprova o plano (salvando antes as edições pendentes) e segue para os episódios.
async function aprovar(): Promise<void> {
  const id = projeto_atual.projeto?.id
  if (!id) return
  erro_envio.value = null
  aprovando.value = true
  try {
    if (tem_edicoes()) {
      const plano = plano_ref.value?.obter_plano() ?? null
      if (!plano) {
        erro_envio.value = { mensagem: 'Não foi possível salvar as edições do plano.', sugestao: 'Preencha título, resumo e momentos de cada episódio.' }
        return
      }
      if (!(await salvar_e_atualizar(plano))) return
    }
    await aprovar_plano(id)
    plano_alterado.value = false
    await router.push(`/projetos/${id}/episodios`)
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao aprovar o plano.')
  } finally {
    aprovando.value = false
  }
}

// Aviso ao sair com edições não salvas: troca de rota (diálogo) e fechar/recarregar a aba.
const dialogo_sair = ref(false)
let resolver_saida: ((sair: boolean) => void) | null = null
function decidir_saida(sair: boolean): void {
  dialogo_sair.value = false
  resolver_saida?.(sair)
  resolver_saida = null
}
onBeforeRouteLeave(() => {
  if (!tem_edicoes()) return true
  return new Promise<boolean>((resolve) => {
    resolver_saida = resolve
    dialogo_sair.value = true
  })
})
function antes_de_descarregar(ev: Event): void {
  if (tem_edicoes()) ev.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', antes_de_descarregar))
onBeforeUnmount(() => window.removeEventListener('beforeunload', antes_de_descarregar))

// Com enredo, o botão abre o diálogo (instrução opcional); sem enredo, gera direto.
const dialogo_plano = ref(false)
const instrucao = ref('')
function pedir_gerar(): void {
  if (projeto_atual.projeto?.enredo) {
    instrucao.value = ''
    dialogo_plano.value = true
  } else {
    void gerar()
  }
}
function confirmar_gerar_plano(): void {
  const texto = instrucao.value.trim()
  dialogo_plano.value = false
  void gerar(texto || undefined)
}

// resumo-fiel-documento · 4.2 · Modo resumo com documento: antes de gerar o plano, a IA extrai os fatos
// (job `fatos:<id>`), o usuário escolhe quais entram e "Gerar episódios" usa o mesmo fluxo do plano.
const modo_resumo = computed(
  () => !!projeto_atual.projeto?.documento_nome && projeto_atual.projeto?.modo_documento === 'resumo',
)
const fatos = ref<RespostaFatos | null>(null)
const tem_fatos = computed(() => (fatos.value?.fatos.length ?? 0) > 0)
const lista_ref = ref<InstanceType<typeof ListaFatos> | null>(null)
const job_fatos = computed(() => projeto_atual.job_fatos)
const enviando_extracao = ref(false)
const extraindo = computed(
  () =>
    enviando_extracao.value || job_fatos.value?.status === 'pendente' || job_fatos.value?.status === 'executando',
)
const pode_gerar_episodios = computed(
  () => (fatos.value?.estimativa.fatos ?? 0) >= 1 && !gerando.value && !extraindo.value,
)
const dialogo_extrair = ref(false)

async function carregar_fatos(): Promise<void> {
  const id = projeto_atual.projeto?.id
  if (!id || !modo_resumo.value) return
  try {
    const r = await listar_fatos(id)
    if (projeto_atual.projeto?.id === id) fatos.value = r
  } catch {
    // sem fatos: a tela oferece extrair
  }
}
onMounted(carregar_fatos)
watch(modo_resumo, (ativo) => {
  if (ativo) void carregar_fatos()
})

// Extração concluída: recarrega a contagem e a lista.
watch(
  () => job_fatos.value?.status,
  async (status, anterior) => {
    if (status !== 'concluido' || anterior === 'concluido') return
    await carregar_fatos()
    await lista_ref.value?.recarregar()
  },
)

async function extrair(): Promise<void> {
  const id = projeto_atual.projeto?.id
  if (!id) return
  dialogo_extrair.value = false
  erro_envio.value = null
  enviando_extracao.value = true
  try {
    await extrair_fatos(id)
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao extrair os fatos do documento.')
  } finally {
    enviando_extracao.value = false
  }
}

function cancelar_extracao(): void {
  if (!job_fatos.value) return
  fila.cancelar(job_fatos.value.id).catch((e: unknown) => {
    erro_envio.value = {
      mensagem: e instanceof Error ? e.message : 'Não foi possível cancelar a extração.',
      sugestao: null,
    }
  })
}

// Trocar o nível salva `nivel_resumo` (o servidor remarca os fatos) e recarrega a lista.
async function trocar_nivel(nivel: NivelResumo): Promise<void> {
  const id = projeto_atual.projeto?.id
  if (!id) return
  erro_envio.value = null
  try {
    await atualizar_projeto(id, { nivel_resumo: nivel })
    await Promise.all([carregar_fatos(), lista_ref.value?.recarregar()])
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao trocar o nível do resumo.')
  }
}

async function gerar(instrucao_ia?: string): Promise<void> {
  const id = projeto_atual.projeto?.id
  if (!id) return
  erro_envio.value = null
  enfileirando.value = true
  try {
    if (instrucao_ia) await gerar_enredo(id, instrucao_ia)
    else await gerar_enredo(id)
  } catch (e: unknown) {
    registrar_erro(e, 'Falha ao gerar o enredo.')
  } finally {
    enfileirando.value = false
  }
}
</script>

<template>
  <section data-testid="aba-plano">
    <v-alert
      v-if="erro"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-4"
      data-testid="alerta-erro-geracao"
    >
      <div class="font-weight-medium">{{ erro.mensagem }}</div>
      <div v-if="erro.sugestao" class="text-body-2 mt-1">{{ erro.sugestao }}</div>
    </v-alert>

    <progresso-job v-if="gerando && job" :job="job" class="mb-4" @cancelar="cancelar" />

    <template v-if="modo_resumo">
      <progresso-job v-if="extraindo && job_fatos" :job="job_fatos" class="mb-4" @cancelar="cancelar_extracao" />
      <div v-if="!tem_fatos" class="d-flex justify-space-between align-center ga-3 flex-wrap mb-4" data-testid="sem-fatos">
        <p class="text-body-2 text-medium-emphasis mb-0">
          Primeiro a IA lê o documento e lista os fatos, com a página de cada um. Depois você escolhe quais
          entram nos episódios.
        </p>
        <v-btn color="primary" :loading="extraindo" :disabled="extraindo" data-testid="btn-extrair-fatos" @click="extrair">
          Extrair fatos
        </v-btn>
      </div>
      <template v-else-if="projeto_atual.projeto">
        <lista-fatos
          ref="lista_ref"
          :projeto-id="projeto_atual.projeto.id"
          class="mb-4"
          @alterado="fatos = $event"
          @nivel="trocar_nivel"
        />
        <div class="d-flex justify-end ga-3 flex-wrap mb-4">
          <v-btn
            variant="tonal"
            :loading="extraindo"
            :disabled="extraindo || gerando"
            data-testid="btn-extrair-de-novo"
            @click="dialogo_extrair = true"
          >
            Extrair de novo
          </v-btn>
          <v-btn
            color="primary"
            :loading="gerando"
            :disabled="!pode_gerar_episodios"
            data-testid="btn-gerar-episodios"
            @click="pedir_gerar"
          >
            Gerar episódios
          </v-btn>
        </div>
      </template>
    </template>

    <div v-else class="d-flex justify-space-between align-center ga-3 flex-wrap mb-4">
      <p class="text-body-2 text-medium-emphasis mb-0" data-testid="texto-estado-enredo">
        {{
          gerando
            ? 'Gerando o roteiro…'
            : projeto_atual.projeto?.enredo
              ? 'Gerado. Gerar o plano de novo substitui o plano e as cenas atuais.'
              : 'Ainda não gerado.'
        }}
      </p>
      <v-btn color="primary" :loading="gerando" :disabled="gerando" data-testid="btn-gerar-enredo" @click="pedir_gerar">
        <v-icon :icon="mdiRefresh" size="18" class="me-2" />
        {{ erro ? 'Gerar de novo' : projeto_atual.projeto?.enredo ? 'Gerar o plano de novo' : 'Gerar roteiro' }}
      </v-btn>
    </div>

    <template v-if="mostrar_episodios">
      <v-alert
        v-if="!plano_aprovado"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-4"
        data-testid="aviso-aprovar-plano"
      >
        Revise o plano e aprove para gerar o episódio 1.
      </v-alert>
      <div class="mb-4">
        <plano-roteiro
          ref="plano_ref"
          :enredo="projeto_atual.projeto?.enredo ?? ''"
          :episodios="episodios"
          :com_documento="com_documento"
          :aprovado="plano_aprovado"
          :salvando="salvando_plano"
          @salvar="ao_salvar"
          @update:alterado="plano_alterado = $event"
        />
      </div>
      <div v-if="!plano_aprovado" class="d-flex justify-end mb-4">
        <v-btn
          color="primary"
          :loading="aprovando"
          :disabled="gerando || aprovando || salvando_plano"
          data-testid="btn-aprovar-plano"
          @click="aprovar"
        >
          Aprovar e gerar o episódio 1
        </v-btn>
      </div>
    </template>

    <div v-if="pode_replanejar" class="d-flex justify-end mb-4">
      <v-btn variant="tonal" color="primary" data-testid="btn-replanejar" @click="dialogo_replanejar = true">
        Replanejar os próximos episódios
      </v-btn>
    </div>

    <v-dialog v-model="dialogo_plano" max-width="520">
      <v-card data-testid="dialogo-gerar-plano">
        <v-card-title>Gerar o plano de novo</v-card-title>
        <v-card-text>
          <v-textarea
            v-model="instrucao"
            label="O que a IA deve mudar?"
            counter="1000"
            maxlength="1000"
            rows="3"
            auto-grow
            variant="outlined"
            data-testid="campo-instrucao"
          />
          <p class="text-body-2 mb-0">O plano atual e as cenas serão substituídos.</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="dialogo_plano = false">Cancelar</v-btn>
          <v-btn color="primary" variant="flat" data-testid="confirmar-gerar-plano" @click="confirmar_gerar_plano">
            Gerar o plano de novo
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="dialogo_extrair" max-width="480">
      <v-card data-testid="dialogo-extrair-de-novo">
        <v-card-title>Extrair de novo</v-card-title>
        <v-card-text>Os fatos não usados em episódios serão substituídos.</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="dialogo_extrair = false">Cancelar</v-btn>
          <v-btn color="primary" variant="flat" data-testid="confirmar-extrair-de-novo" @click="extrair">
            Extrair de novo
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <dialogo-replanejar v-model="dialogo_replanejar" @confirmar="replanejar" />

    <v-dialog v-model="dialogo_sair" max-width="480" persistent>
      <v-card data-testid="dialogo-sair">
        <v-card-text>Há edições não salvas no plano. Sair sem salvar?</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn data-testid="ficar" @click="decidir_saida(false)">Ficar</v-btn>
          <v-btn color="error" variant="flat" data-testid="sair-sem-salvar" @click="decidir_saida(true)">Sair sem salvar</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>
