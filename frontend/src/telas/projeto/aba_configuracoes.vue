<script setup lang="ts">
// Aba Configurações: um formulário só com os campos do projeto e "Salvar" que grava tudo num único
// PUT. À vista: título, ideia, visual, voz e duração; os campos técnicos ficam em "Avançado"
// (avancado_configuracoes). Mudar a ideia pede
// confirmação, porque o plano e as cenas são gerados de novo. Documento: só leitura, exceto o modo (e o nível do resumo).
// Mudar a duração do episódio também pede confirmação quando há documento (a divisão muda).
import { computed, onMounted, ref, watch } from 'vue'
import {
  atualizar_projeto,
  gerar_enredo,
  listar_loras,
  listar_modelos,
  listar_modelos_ollama,
  listar_vozes,
  type Modelo,
  type Projeto,
  type Voz,
} from '../../api'
import AvancadoConfiguracoes from '../../componentes/projeto/avancado_configuracoes.vue'
import CardsVisual from '../../componentes/projeto/cards_visual.vue'
import VozConfig from '../../componentes/voz/voz_config.vue'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

type ModoVoz = 'narrado' | 'personagens'

const projeto_atual = useProjetoAtualStore()

const titulo = ref('')
const ideia = ref('')
const modelo = ref('')
const estilo = ref<string | null>(null)
const checkpoint = ref<string | null>(null)
const modo_voz = ref<ModoVoz>('narrado')
const voz_narrador = ref<string | null>(null)
const visual = ref<string | null>(null)
const modo_video = ref<string>('ken_burns')
const modelo_movimento = ref<string>('ltx')
const fallback = ref(false)
const max_min = ref(5)
type ModoDocumento = Projeto['modo_documento']
type NivelResumo = Projeto['nivel_resumo']
const modo_documento = ref<ModoDocumento>('resumo')
const nivel_resumo = ref<NivelResumo>('equilibrado')
const MODOS_DOCUMENTO: Array<{ valor: ModoDocumento; rotulo: string }> = [
  { valor: 'integral', rotulo: 'Integral (narra o trecho inteiro)' },
  { valor: 'resumo', rotulo: 'Resumo fiel (conta só os fatos relevantes, sem inventar)' },
  { valor: 'inspiracao', rotulo: 'Inspiração (usa o documento como base e pode adaptar)' },
]
const NIVEIS_RESUMO: Array<{ valor: NivelResumo; rotulo: string }> = [
  { valor: 'essencial', rotulo: 'Essencial' },
  { valor: 'equilibrado', rotulo: 'Equilibrado' },
  { valor: 'detalhado', rotulo: 'Detalhado' },
]
const DURACOES = [3, 4, 5, 6, 7, 8, 9, 10]
const aviso_duracao = ref(false)

const modelos_ollama = ref<Array<{ nome: string; tamanho_bytes: number | null }>>([])
const loras = ref<string[]>([])
const checkpoints = ref<Modelo[]>([])
const vozes = ref<Voz[]>([])
const salvando = ref(false)
const erro = ref<string | null>(null)
const dialogo_ideia = ref(false)

// Preenche o formulário com um projeto (o do store, ou o devolvido pelo PUT).
function preencher(p: Projeto): void {
  titulo.value = p.titulo
  ideia.value = p.descricao ?? ''
  modelo.value = p.modelo
  estilo.value = p.estilo ?? null
  checkpoint.value = p.checkpoint ?? null
  modo_voz.value = p.modo_voz === 'personagens' ? 'personagens' : 'narrado'
  voz_narrador.value = p.voz_narrador ?? null
  visual.value = p.visual ?? null
  modo_video.value = p.modo_video
  modelo_movimento.value = p.modelo_movimento ?? 'ltx'
  fallback.value = p.fallback_ken_burns ?? false
  max_min.value = p.max_min_episodio
  modo_documento.value = p.modo_documento ?? 'resumo'
  nivel_resumo.value = p.nivel_resumo ?? 'equilibrado'
}
// ...e de novo se o store for recarregado.
watch(
  () => projeto_atual.projeto,
  (p) => {
    if (p) preencher(p)
  },
  { immediate: true },
)

function tamanho(bytes: number | null): string {
  return bytes == null ? '' : ` (${(bytes / 1_000_000_000).toFixed(1).replace('.', ',')} GB)`
}
const itens_modelo = computed(() => {
  const itens = modelos_ollama.value.map((m) => ({ title: `${m.nome}${tamanho(m.tamanho_bytes)}`, value: m.nome }))
  // O modelo gravado continua escolhível mesmo que o Ollama não o liste agora.
  if (modelo.value && !itens.some((i) => i.value === modelo.value)) itens.unshift({ title: modelo.value, value: modelo.value })
  return itens
})
// voz_config só aplica o valor e devolve: quem grava é o "Salvar" desta aba.
async function definir_modo_voz(v: ModoVoz): Promise<void> {
  modo_voz.value = v
}
async function definir_voz_narrador(v: string): Promise<void> {
  voz_narrador.value = v
}
async function definir_voz_personagem(): Promise<void> {
  // Vozes por personagem continuam na etapa de voz (gravam direto no personagem).
}

const ideia_alterada = computed(() => ideia.value !== (projeto_atual.projeto?.descricao ?? ''))

const duracao_alterada = computed(() => max_min.value !== projeto_atual.projeto?.max_min_episodio)
const tem_documento = computed(() => !!projeto_atual.projeto?.documento_nome)
// Só a duração mudou (a ideia não): o diálogo usa o texto próprio da duração.
const dialogo_so_duracao = computed(() => !ideia_alterada.value && duracao_alterada.value)

function pedir_salvar(): void {
  erro.value = null
  aviso_duracao.value = false
  if (ideia_alterada.value || (duracao_alterada.value && tem_documento.value)) dialogo_ideia.value = true
  else void salvar(false)
}

async function salvar(regerar: boolean): Promise<void> {
  const p = projeto_atual.projeto
  if (!p) return
  dialogo_ideia.value = false
  erro.value = null
  const sem_doc_duracao = !tem_documento.value && duracao_alterada.value
  salvando.value = true
  try {
    // O PUT exige o corpo completo (campo ausente volta ao padrão).
    const atualizado = await atualizar_projeto(p.id, {
      titulo: titulo.value,
      descricao: ideia.value,
      modelo: modelo.value,
      estilo: estilo.value,
      resolucao: p.resolucao,
      duracao_cena_s: p.duracao_cena_s,
      num_cenas: p.num_cenas,
      modo_voz: modo_voz.value,
      visual: visual.value,
      voz_narrador: voz_narrador.value,
      checkpoint: checkpoint.value,
      modo_video: modo_video.value,
      modelo_movimento: modelo_movimento.value,
      fallback_ken_burns: fallback.value,
      max_min_episodio: max_min.value,
      modo_documento: modo_documento.value,
      nivel_resumo: nivel_resumo.value,
    })
    if (atualizado) preencher(atualizado)
    if (regerar) await gerar_enredo(p.id)
    await projeto_atual.recarregar()
    aviso_duracao.value = sem_doc_duracao
  } catch (e: unknown) {
    erro.value = e instanceof Error ? e.message : 'Não foi possível salvar as configurações.'
  } finally {
    salvando.value = false
  }
}

// vozes-gratis · 4.2 · Voz criada no diálogo "Criar voz": recarrega o catálogo do seletor.
async function recarregar_vozes(): Promise<void> {
  try {
    vozes.value = await listar_vozes()
  } catch {
    // Mantém a lista anterior; o seletor segue funcionando.
  }
}

onMounted(async () => {
  const [ollama, estilos, cps, vs] = await Promise.allSettled([
    listar_modelos_ollama(),
    listar_loras(),
    listar_modelos(),
    listar_vozes(),
  ])
  if (ollama.status === 'fulfilled') modelos_ollama.value = ollama.value
  if (estilos.status === 'fulfilled') loras.value = estilos.value
  if (cps.status === 'fulfilled') checkpoints.value = cps.value
  if (vs.status === 'fulfilled') vozes.value = vs.value
})
</script>

<template>
  <section data-testid="aba-configuracoes">
    <v-form @submit.prevent="pedir_salvar">
      <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-4" data-testid="erro-config-aba">
        {{ erro }}
      </v-alert>

      <v-card flat class="mb-4">
        <v-card-text class="d-flex flex-column ga-4">
          <v-text-field v-model="titulo" label="Título" variant="outlined" density="comfortable" hide-details data-testid="campo-titulo" />
          <v-textarea
            v-model="ideia"
            label="Ideia da história"
            variant="outlined"
            rows="4"
            auto-grow
            hide-details
            data-testid="campo-ideia"
          />
          <v-select
            v-model="max_min"
            :items="DURACOES"
            label="Duração média do episódio (minutos)"
            variant="outlined"
            density="comfortable"
            hide-details
            data-testid="select-duracao"
          />
          <v-alert v-if="aviso_duracao" type="info" variant="tonal" density="compact" data-testid="aviso-duracao">
            A duração nova vale para os episódios ainda não gerados.
          </v-alert>
          <cards-visual v-model="visual" />
        </v-card-text>
      </v-card>

      <voz-config
        :modo="modo_voz"
        :voz_narrador="voz_narrador || vozes[0]?.id || null"
        :personagens="[]"
        :vozes="vozes"
        :desabilitado="salvando"
        :salvar_modo="definir_modo_voz"
        :salvar_voz_narrador="definir_voz_narrador"
        :salvar_voz_personagem="definir_voz_personagem"
        @vozes-alteradas="recarregar_vozes"
      />

      <v-expansion-panels class="mb-4">
        <v-expansion-panel title="Avançado" data-testid="painel-avancado">
          <v-expansion-panel-text>
            <avancado-configuracoes
              v-model:modelo="modelo"
              v-model:estilo="estilo"
              v-model:checkpoint="checkpoint"
              v-model:modo_video="modo_video"
              v-model:modelo_movimento="modelo_movimento"
              v-model:fallback="fallback"
              :itens_modelo="itens_modelo"
              :loras="loras"
              :catalogo="checkpoints"
              @personalizar="visual = 'personalizado'"
            />
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>

      <v-card flat class="mb-4" data-testid="config-somente-leitura">
        <v-card-text class="text-body-2">
          <div class="text-subtitle-2 mb-2">Informações do projeto</div>
          <div data-testid="config-documento">
            Documento: {{ projeto_atual.projeto?.documento_nome ?? 'nenhum' }}
            <span v-if="projeto_atual.projeto?.documento_paginas_total">
              · Páginas: {{ projeto_atual.projeto.documento_pagina_inicio }}–{{ projeto_atual.projeto.documento_pagina_fim }}
              de {{ projeto_atual.projeto.documento_paginas_total }}
            </span>
          </div>
          <template v-if="tem_documento">
            <v-radio-group
              v-model="modo_documento"
              label="Como usar o documento"
              color="primary"
              hide-details
              class="mt-3"
              data-testid="seletor-modo-documento"
            >
              <v-radio v-for="m in MODOS_DOCUMENTO" :key="m.valor" :value="m.valor" :label="m.rotulo" />
            </v-radio-group>
            <v-radio-group
              v-if="modo_documento === 'resumo'"
              v-model="nivel_resumo"
              label="Nível do resumo"
              color="primary"
              inline
              hide-details
              data-testid="seletor-nivel-resumo"
            >
              <v-radio v-for="n in NIVEIS_RESUMO" :key="n.valor" :value="n.valor" :label="n.rotulo" />
            </v-radio-group>
          </template>
        </v-card-text>
      </v-card>

      <v-btn color="primary" :loading="salvando" :disabled="salvando" data-testid="btn-salvar-config" @click="pedir_salvar">Salvar</v-btn>
    </v-form>

    <v-dialog v-model="dialogo_ideia" max-width="480">
      <v-card data-testid="dialogo-ideia">
        <v-card-title>{{ dialogo_so_duracao ? 'Salvar a nova duração?' : 'Salvar a nova ideia?' }}</v-card-title>
        <v-card-text v-if="dialogo_so_duracao">
          A divisão do documento em episódios muda com a duração. O plano e as cenas serão gerados de novo.
        </v-card-text>
        <v-card-text v-else>O plano e as cenas serão gerados de novo a partir da nova ideia.</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn data-testid="cancelar-ideia" @click="dialogo_ideia = false">Cancelar</v-btn>
          <v-btn color="primary" variant="flat" data-testid="confirmar-ideia" @click="salvar(true)">Salvar e gerar de novo</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>
