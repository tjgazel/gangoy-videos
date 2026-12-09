<!-- projetos-e-cast · 4.4 · Tela "Novo projeto": wizard de 2 passos (Ideia e Técnica). Ao criar:
     projeto → personagens-semente (só o nome) → enredo enfileirado → etapa Roteiro, onde a geração
     aparece ao vivo. Se as sementes ou o enredo falharem depois de criar o projeto, navega mesmo assim
     para o Roteiro, onde há "Gerar de novo".
     estudio-base · 4.5 · D9 · vive em /canais/:id/series/nova: lê o canal da rota, mostra o nome no topo e
     cria a série com o `canal_id`; canal inexistente mostra a mensagem e o link para /canais. -->
<template>
  <v-container class="pb-16" max-width="760" data-testid="tela-novo-projeto">
    <v-alert v-if="canal_inexistente" type="error" variant="tonal" data-testid="canal-inexistente">
      Canal não encontrado.
      <v-btn variant="text" to="/canais" class="ms-2" data-testid="link-canais">Voltar aos canais</v-btn>
    </v-alert>

    <template v-else>
      <v-btn variant="text" :to="`/canais/${canal_id}/series`" class="mb-2" data-testid="btn-voltar">
        <v-icon :icon="mdiArrowLeft" size="16" class="me-1" />
        Voltar
      </v-btn>

      <h1 class="text-h4 mb-6">{{ canal ? `Nova série em ${canal.nome}` : 'Nova série' }}</h1>

      <v-stepper v-model="passo" flat border hide-actions alt-labels data-testid="wizard-novo-projeto">
        <v-stepper-header>
          <v-stepper-item :value="1" title="Ideia" :complete="passo > 1" :color="'primary'" />
          <v-divider />
          <v-stepper-item :value="2" title="Técnica" :color="'primary'" />
        </v-stepper-header>

        <v-stepper-window>
          <v-stepper-window-item :value="1">
            <passo-ideia v-model="ideia" :minutos="tecnica.max_min_episodio" @valido="ideia_valida = $event" />
          </v-stepper-window-item>
          <v-stepper-window-item :value="2">
            <passo-tecnica
              v-model="tecnica"
              :modo-voz="modo_voz"
              @update:modo-voz="modo_voz_escolhido = $event"
              @valido="tecnica_valida = $event"
            />
          </v-stepper-window-item>
        </v-stepper-window>

        <v-alert
          v-if="erro"
          type="error"
          variant="tonal"
          density="compact"
          class="mx-6 mb-4"
          data-testid="alerta-erro"
        >
          {{ erro }}
        </v-alert>

        <div class="d-flex justify-space-between pa-6 pt-2">
          <v-btn
            v-if="passo === 2"
            variant="text"
            :disabled="enviando"
            data-testid="btn-passo-anterior"
            @click="passo = 1"
          >
            Voltar ao passo Ideia
          </v-btn>
          <v-spacer />
          <v-btn
            v-if="passo === 1"
            color="primary"
            :disabled="!ideia_valida"
            data-testid="btn-continuar"
            @click="passo = 2"
          >
            Continuar
          </v-btn>
          <v-btn
            v-else
            color="primary"
            :loading="enviando"
            :disabled="enviando || !ideia_valida || !tecnica_valida"
            data-testid="btn-criar"
            @click="submeter"
          >
            Criar
          </v-btn>
        </div>
      </v-stepper>
    </template>
  </v-container>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { mdiArrowLeft } from '@mdi/js'
import { criar_projeto, criar_personagem, enviar_documento, gerar_enredo } from '../api'
import PassoIdeia from '../componentes/projeto/passo_ideia.vue'
import PassoTecnica from '../componentes/projeto/passo_tecnica.vue'
import { useCanaisStore } from '../stores/canais'

const router = useRouter()
const route = useRoute()
const canais = useCanaisStore()

// Canal da rota: carregado pela store (o topo usa o mesmo `canais.atual` para a migalha).
const canal_id = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const canal = computed(() => (canais.atual?.id === canal_id.value ? canais.atual : null))
const canal_lido = ref(false)
const canal_inexistente = computed(() => canal_lido.value && !canal.value)
watch(
  canal_id,
  async (id) => {
    if (!id) return
    canal_lido.value = false
    if (canais.atual?.id !== id) await canais.abrir(id)
    if (id === canal_id.value) canal_lido.value = true
  },
  { immediate: true },
)

const passo = ref(1)
const enviando = ref(false)
const erro = ref<string | null>(null)

const ideia = ref({
  titulo: '',
  lore: '',
  sementes: [] as string[],
  documento: null as File | null,
  pagina_inicio: '',
  pagina_fim: '',
  modo_documento: 'resumo' as 'integral' | 'resumo' | 'inspiracao',
  nivel_resumo: 'equilibrado' as 'essencial' | 'equilibrado' | 'detalhado',
})
const tecnica = ref({
  modelo: '',
  resolucao: '720p' as '720p' | '1080p',
  estilo: null as string | null,
  modo_video: 'ken_burns' as 'ken_burns' | 'movimento',
  modelo_movimento: 'ltx' as 'ltx' | 'wan',
  max_min_episodio: 5,
  visual: 'desenho_2d' as string | null,
})
// Vozes: sem escolha do usuário, o padrão segue o elenco (semente ou documento → uma voz por personagem).
const modo_voz_escolhido = ref<'narrado' | 'personagens' | null>(null)
const modo_voz = computed<'narrado' | 'personagens'>(
  () =>
    modo_voz_escolhido.value ??
    (ideia.value.sementes.length > 0 || ideia.value.documento ? 'personagens' : 'narrado'),
)
const ideia_valida = ref(false)
const tecnica_valida = ref(false)

async function submeter(): Promise<void> {
  if (enviando.value || !canal.value) return
  erro.value = null
  enviando.value = true
  let id: string
  try {
    // Sem `num_cenas` nem `duracao_cena_s`: o modelo decide a estrutura (D-1).
    const projeto = await criar_projeto({
      canal_id: canal_id.value,
      titulo: ideia.value.titulo.trim(),
      descricao: ideia.value.lore.trim(),
      modelo: tecnica.value.modelo,
      resolucao: tecnica.value.resolucao,
      estilo: tecnica.value.estilo,
      modo_video: tecnica.value.modo_video,
      modelo_movimento: tecnica.value.modelo_movimento,
      visual: tecnica.value.visual,
      max_min_episodio: tecnica.value.max_min_episodio,
      modo_voz: modo_voz.value,
      modo_documento: ideia.value.modo_documento ?? 'resumo',
      nivel_resumo: ideia.value.nivel_resumo ?? 'equilibrado',
    })
    id = projeto.id
  } catch (e: unknown) {
    erro.value = e instanceof Error ? e.message : 'Erro ao criar o projeto.'
    enviando.value = false
    return
  }
  // Documento recusado: o projeto criado fica; mostra erro e sugestão e não gera sementes nem enredo.
  if (ideia.value.documento) {
    try {
      const { pagina_inicio, pagina_fim } = ideia.value
      if (pagina_inicio || pagina_fim) await enviar_documento(id, ideia.value.documento, { pagina_inicio, pagina_fim })
      else await enviar_documento(id, ideia.value.documento)
    } catch (e: unknown) {
      const mensagem = e instanceof Error ? e.message : 'Erro ao enviar o documento.'
      const sugestao = (e as { sugestao?: string }).sugestao
      erro.value = sugestao ? `${mensagem} ${sugestao}` : mensagem
      enviando.value = false
      return
    }
  }
  // Projeto criado: falhas daqui em diante não impedem de abrir o Roteiro (lá há "Gerar de novo").
  for (const nome of ideia.value.sementes) {
    try {
      await criar_personagem(id, { nome })
    } catch {
      // a semente pode ser adicionada depois na etapa Personagens
    }
  }
  try {
    await gerar_enredo(id)
  } catch {
    // o Roteiro oferece "Gerar de novo"
  }
  enviando.value = false
  await router.push(`/projetos/${id}/roteiro`)
}
</script>
