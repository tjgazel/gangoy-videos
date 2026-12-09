<!-- F0 · T-11 · Painel de ferramentas (C-5): chip de status por ferramenta
     (ok/ausente/falha) + ações "Verificar" e "Instalar" idempotentes (D-8).
     Falha exibe a mensagem em pt-BR devolvida pela API; Ollama nunca é
     instalado pelo app (D-6) — a mensagem explica. Durante a instalação, o
     card mostra o progresso ao vivo do evento SSE `ferramenta_progresso`
     (T-3 · D-18). -->
<template>
  <section data-testid="tela-ferramentas">
    <h2 class="text-h6 font-weight-semibold mb-2">Ferramentas</h2>
    <p class="text-body-2 text-medium-emphasis mb-4">
      As ações são idempotentes: instalar o que já está disponível é um no-op
      seguro. O Ollama é apenas detectado — o app nunca o instala.
    </p>

    <v-alert v-if="erro_carregamento" type="error" density="compact" class="mb-4" data-testid="erro-carregamento">
      {{ erro_carregamento }}
    </v-alert>

    <!-- permissao-na-origem · D5: alerta único, só quando a checagem de gravação falha. -->
    <v-alert
      v-if="gravacao && gravacao.estado === 'falhou'"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-4"
      data-testid="alerta-gravacao"
    >
      <div class="break-word">{{ gravacao.mensagem }}</div>
      <div v-if="partes_sugestao.texto" class="break-word mt-1">{{ partes_sugestao.texto }}</div>
      <div v-if="partes_sugestao.comando" class="mono break-word mt-1 user-select-all">{{ partes_sugestao.comando }}</div>
    </v-alert>

    <!-- Uma card por ferramenta: ícone, rótulo, status, mensagem e ações.
         O padrão é o mesmo dos cards do dashboard (outlined). -->
    <v-row dense>
      <v-col v-for="item in itens" :key="item.nome" cols="12">
        <v-card variant="outlined" class="pa-4" :data-testid="`ferramenta-${item.nome}`">
          <div class="d-flex flex-wrap align-center ga-2 ga-y-3">
            <v-icon :icon="icone_de(item.nome)" size="26" color="primary" class="shrink-0" />
            <span class="text-subtitle-1">{{ item.rotulo }}</span>
            <v-chip
              size="x-small"
              :color="cor_status(item.estado)"
              variant="flat"
              data-testid="status-ferramenta"
              :data-estado="item.estado"
            >
              {{ item.estado }}{{ item.versao ? ` · ${item.versao}` : '' }}
            </v-chip>
            <!-- ativar-cuda-gpu · T-3.1: chip separado que só aparece quando o
                 backend indica o torch CUDA (torch_cuda !== null). ok →
                 "ativo" (success); presente mas sem CUDA → "desativado"
                 (warning); null (sem torch / não instalado) → nada. -->
            <v-chip
              v-if="item.torch_cuda !== null"
              size="small"
              :color="item.torch_cuda ? 'success' : 'warning'"
              variant="flat"
              data-testid="status-cuda"
            >
              CUDA: {{ item.torch_cuda ? 'ativo' : 'desativado' }}
            </v-chip>
            <v-spacer />
            <div class="d-flex ga-2">
              <v-btn
                size="small"
                variant="tonal"
                :prepend-icon="mdiRefresh"
                :disabled="ocupada === `${item.nome}:verificar`"
                data-testid="acao-verificar"
                @click="agir(item.nome, 'verificar')"
              >
                Verificar
              </v-btn>
              <!-- permissoes-ferramentas · D10: Instalar só quando não está ok; Atualizar só com versão nova. -->
              <v-btn
                v-if="item.nome !== 'ollama' && item.estado !== 'ok'"
                size="small"
                variant="tonal"
                :prepend-icon="mdiDownload"
                :disabled="em_instalacao(item.nome)"
                data-testid="acao-instalar"
                @click="agir(item.nome, 'instalar')"
              >
                Instalar
              </v-btn>
              <v-btn
                v-if="item.estado === 'ok' && item.versao_disponivel"
                size="small"
                variant="tonal"
                color="primary"
                :prepend-icon="mdiDownload"
                :disabled="em_instalacao(item.nome)"
                data-testid="acao-atualizar"
                @click="agir(item.nome, 'atualizar')"
              >
                Atualizar para {{ item.versao_disponivel }}
              </v-btn>
            </div>
          </div>
          <div class="text-body-2 text-medium-emphasis break-word mt-2 ps-10" data-testid="mensagem-status">
            <!-- Instalação em curso: progresso ao vivo pelo evento SSE
                 `ferramenta_progresso` (T-3 · D-18) — barra determinística
                 com contador de MB na fase de download e indeterminística
                 com o rótulo da fase na extração e no pip. -->
            <template v-if="em_instalacao(item.nome)">
              <v-progress-linear
                class="mb-1"
                color="primary"
                :indeterminate="percentual === null"
                :model-value="percentual ?? 0"
                data-testid="barra-progresso"
              />
              <span data-testid="rotulo-progresso">
                {{ progresso ? rotulo_fase(progresso.fase) : 'Instalando…' }}
                <template v-if="contador_mb"> · {{ contador_mb }}</template>
              </span>
            </template>
            <template v-else>
              {{ item.mensagem }}
            </template>
          </div>
          <!-- vozes-padrao · 4.11: conteúdo extra do cartão, por ferramenta (slot `cartao-<nome>`),
               como a GPU do VoxCPM2 e do ComfyUI e os botões de voz, que a tela Sistema preenche. -->
          <div v-if="$slots[`cartao-${item.nome}`]" class="mt-3 ps-10" :data-testid="`extra-${item.nome}`">
            <slot :name="`cartao-${item.nome}`" :item="item" />
          </div>
        </v-card>
      </v-col>
    </v-row>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  mdiCogOutline,
  mdiDownload,
  mdiFilmstrip,
  mdiImage,
  mdiLanguagePython,
  mdiMicrophone,
  mdiRefresh,
  mdiRobot,
} from '@mdi/js'
import type { Gravacao } from '@compartilhado/contratos'
import { acao_ferramenta, obter_ferramentas, type StatusFerramenta } from '../../api'
import { useFilaStore } from '../../stores/fila'

const fila = useFilaStore()

// Ícone por ferramenta (conjunto mdi-svg, padrão do app).
const ICONES: Record<string, string> = {
  ffmpeg: mdiFilmstrip,
  ollama: mdiRobot,
  python: mdiLanguagePython,
  comfyui: mdiImage,
  voxcpm: mdiMicrophone,
  download: mdiDownload,
}
function icone_de(nome: StatusFerramenta['nome']): string {
  return ICONES[String(nome)] ?? mdiCogOutline
}

const itens = ref<StatusFerramenta[]>([])
const gravacao = ref<Gravacao | null>(null)
// Separa o comando entre crases da sugestão para exibi-lo em fonte mono selecionável.
const partes_sugestao = computed<{ texto: string; comando: string }>(() => {
  const sugestao = gravacao.value?.sugestao ?? ''
  const m = /`([^`]+)`/.exec(sugestao)
  if (!m) return { texto: '', comando: sugestao }
  return { texto: sugestao.replace(m[0], '').replace(/\s*:\s*$/, ':').trim(), comando: m[1] }
})
const erro_carregamento = ref('')
// "nome:acao" em execução; desabilita o botão correspondente (ações idempotentes,
// mas evita cliques duplos em sequência).
const ocupada = ref<string | null>(null)

// T-3 · D-18 · progresso da instalação ao vivo (evento SSE
// `ferramenta_progresso`): nulo enquanto nenhuma instalação roda. Uma
// instalação de cada vez (ocupada é único), então um estado basta.
interface ProgressoFerramenta {
  fase: 'baixando' | 'extraindo' | 'pip'
  bytes: number | undefined
  total: number | undefined
}
const progresso = ref<ProgressoFerramenta | null>(null)
// Desinscrição do `fila.ouvir`: não reativa de propósito (o que é reativo é `progresso`).
// A conexão SSE é a única da fila (D-10); aqui só se assina o tipo de evento.
let desinscrever_progresso: (() => void) | null = null
// Ferramenta em instalação (ou null): derivada de `ocupada`.
const instalando_nome = computed<string | null>(() => {
  const marca = ocupada.value
  if (!marca) return null
  for (const sufixo of [':instalar', ':atualizar']) {
    if (marca.endsWith(sufixo)) return marca.slice(0, -sufixo.length)
  }
  return null
})
function em_instalacao(nome: string): boolean {
  return instalando_nome.value === nome
}
// Barra determinística: bytes/total em %, truncado a 100; null sem total
// (barra indeterminística).
const percentual = computed<number | null>(() => {
  const p = progresso.value
  if (!p || p.bytes === undefined || p.total === undefined || p.total <= 0) return null
  return Math.min(100, Math.floor((p.bytes / p.total) * 100))
})
// Contador "X MB de Y MB" (1 casa decimal, vírgula)
// só na fase de download com total conhecido.
const contador_mb = computed<string | null>(() => {
  const p = progresso.value
  if (!p || p.fase !== 'baixando' || p.bytes === undefined || p.total === undefined) return null
  const mb = (b: number): string => (b / 1048576).toFixed(1).replace('.', ',')
  return `${mb(p.bytes)} MB de ${mb(p.total)} MB`
})

// Rótulo em pt-BR por fase de instalação (D-18).
function rotulo_fase(fase: ProgressoFerramenta['fase']): string {
  switch (fase) {
    case 'baixando':
      return 'Baixando…'
    case 'extraindo':
      return 'Extraindo…'
    case 'pip':
      return 'Instalando dependências (pip)…'
  }
}

// Assina o evento `ferramenta_progresso` da conexão da fila (só durante a instalação,
// D-18); no-op se já assinado. Desinscreve no fim da ação e no onUnmounted.
function abrir_progresso(): void {
  if (desinscrever_progresso) return
  progresso.value = null
  desinscrever_progresso = fila.ouvir('ferramenta_progresso', (dados) => {
    const quadro = dados as { nome: string; fase: ProgressoFerramenta['fase']; bytes?: number; total?: number }
    // Só a ferramenta em instalação: eventos de outra (reconexão, resíduo)
    // não tocam o estado.
    if (quadro.nome !== instalando_nome.value) return
    progresso.value = { fase: quadro.fase, bytes: quadro.bytes, total: quadro.total }
  })
}

// Desinscreve e zera o progresso (o card volta à mensagem de status).
function fechar_progresso(): void {
  desinscrever_progresso?.()
  desinscrever_progresso = null
  progresso.value = null
}

function cor_status(estado: StatusFerramenta['estado']): string {
  switch (estado) {
    case 'ok':
      return 'success'
    case 'ausente':
      return 'warning'
    case 'falha':
      return 'error'
  }
}

async function recarregar(): Promise<void> {
  try {
    const resposta = await obter_ferramentas()
    itens.value = resposta.ferramentas
    gravacao.value = resposta.gravacao
    erro_carregamento.value = ''
  } catch (erro) {
    // API fora do ar: mantém a lista vazia e avisa em pt-BR (C-5).
    erro_carregamento.value =
      erro instanceof Error ? erro.message : 'Não foi possível carregar as ferramentas.'
  }
}

async function agir(nome: StatusFerramenta['nome'], acao: 'verificar' | 'instalar' | 'atualizar'): Promise<void> {
  const marca = `${String(nome)}:${acao}`
  ocupada.value = marca
  if (acao !== 'verificar') abrir_progresso()
  try {
    const { ferramenta: atualizado, gravacao: nova } = await acao_ferramenta(nome, acao)
    gravacao.value = nova
    const posicao = itens.value.findIndex((i) => i.nome === nome)
    if (posicao === -1) itens.value.push(atualizado)
    else itens.value.splice(posicao, 1, atualizado)
  } catch {
    // A mensagem de falha já chega como estado `falha` quando a API responde;
    // só falha aqui se a própria API estiver fora do ar.
    await recarregar()
  } finally {
    ocupada.value = null
    if (acao !== 'verificar') fechar_progresso()
  }
}

onMounted(() => {
  void recarregar()
})

onUnmounted(() => {
  fechar_progresso()
})
</script>
