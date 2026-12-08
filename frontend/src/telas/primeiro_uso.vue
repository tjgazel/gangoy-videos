<!-- F0 · T-7 · Primeiro uso (C-2): na inicialização o app pede o local do
     workspace com pré-seleção da raiz em dev. Após confirmar (PUT /api/workspace),
     o diálogo fecha e não se repete nas próximas sessões. -->
<template>
  <v-dialog v-model="aberto" persistent max-width="540" data-testid="dialogo-primeiro-uso">
    <v-card>
      <v-card-title class="pb-2">
        <div class="d-flex align-center">
          <v-icon :icon="icone_pasta" :size="30" class="me-3" color="primary" data-testid="icone-primeiro-uso" />
          Bem-vindo ao Gangoy Vídeos
        </div>
      </v-card-title>
      <v-card-text>
        <p class="text-body-2 mb-4">
          Escolha onde o app guarda projetos, logs e o banco de dados local. Esta escolha é
          feita uma única vez; depois dela o app usa o mesmo local.
        </p>
        <v-text-field
          v-model="caminho"
          label="Local do workspace"
          variant="outlined"
          density="comfortable"
          monospace
          data-testid="workspace-caminho"
        />
        <!-- permissao-na-origem: aviso quando as ferramentas não conseguem gravar no workspace. -->
        <v-alert
          v-if="falha"
          type="warning"
          density="compact"
          class="mb-2"
          data-testid="aviso-permissoes"
        >
          <p>O workspace foi salvo, mas as ferramentas não conseguem gravar nele:</p>
          <div class="mt-2">
            {{ falha.mensagem }}
            <div v-if="falha.sugestao" class="mono break-word mt-1 user-select-all">{{ falha.sugestao }}</div>
          </div>
        </v-alert>
        <div v-if="preparando" class="text-body-2" data-testid="preparando-workspace">
          Preparando o workspace…
        </div>
        <div v-if="erro" class="text-error text-body-2" data-testid="erro-primeiro-uso">
          {{ erro }}
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn
          variant="text"
          color="primary"
          data-testid="escolher-pasta"
          :loading="escolhendo"
          @click="escolher"
        >
          <v-icon :icon="icone_escolher" class="mr-2" />
          Escolher…
        </v-btn>
        <v-spacer />
        <v-btn
          color="primary"
          data-testid="confirmar-workspace"
          :loading="salvando"
          @click="falha ? (aberto = false) : confirmar()"
        >
          {{ falha ? 'Continuar' : 'Começar' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { mdiFolderMultiplePlus, mdiFolderOpen } from '@mdi/js'
import { aguardar_api_e_recarregar, MENSAGEM_API_NAO_VOLTOU } from '../aguardar_api'
import { definir_workspace, obter_workspace, type EstadoWorkspace } from '../api'

// Ícones no padrão do estúdio: @mdi/js via :icon (conjunto mdi-svg).
const icone_pasta = mdiFolderMultiplePlus
const icone_escolher = mdiFolderOpen

const ponte = window.gangoy

const aberto = ref(false)
const caminho = ref('')
const sugestao = ref('')
const salvando = ref(false)
const escolhendo = ref(false)
const erro = ref('')
const preparando = ref(false)
// Resultado `falhou` da checagem de gravação (PUT /api/workspace); com falha o diálogo fica aberto até "Continuar".
const falha = ref<NonNullable<EstadoWorkspace['gravacao']> | null>(null)

// T-7 (C-2): nome da pasta de workspace do app (último segmento da sugestão da API).
function nome_pasta_workspace(): string {
  const nome = sugestao.value.split(/[\\/]/).filter(Boolean).pop() ?? ''
  return nome.length > 0 && nome.length <= 64 ? nome : 'GangoyVideosWorkspace'
}

// T-7 (C-2): abre o seletor de pastas do SO; ao cancelar, mantém o caminho atual.
// A pasta escolhida é o local; o app cria a pasta do workspace dentro dela
// (ex.: escolher C:\Documentos → C:\Documentos\GangoyVideosWorkspace).
async function escolher(): Promise<void> {
  if (!ponte?.escolherPastaWorkspace) return
  escolhendo.value = true
  try {
    const pasta = await ponte.escolherPastaWorkspace()
    if (pasta) {
      const base = pasta.replace(/[\\/]+$/, '')
      const nome = nome_pasta_workspace()
      // Se o usuário já escolheu a própria pasta do app, não repete o nome.
      caminho.value = base.toLowerCase().endsWith(nome.toLowerCase()) ? base : `${base}\\${nome}`
    }
  } catch {
    /* seletor indisponível: mantém o caminho digitado manualmente */
  } finally {
    escolhendo.value = false
  }
}

// Só abre o diálogo quando o app ainda não tem workspace confirmado;
// em dev, pré-seleciona a raiz sugerida pela API.
async function definir_estado_inicial(): Promise<void> {
  try {
    const corpo = await obter_workspace()
    if (!corpo.pronto) {
      sugestao.value = corpo.sugestao ?? ''
      caminho.value = corpo.caminho ?? corpo.sugestao
      aberto.value = true
    }
  } catch {
    // API fora do ar: mantém o app usável, sem diálogo travando a inicialização.
  }
}

async function confirmar(): Promise<void> {
  erro.value = ''
  if (!caminho.value.trim()) {
    erro.value = 'Informe o caminho do workspace.'
    return
  }
  salvando.value = true
  try {
    const resposta = await definir_workspace(caminho.value.trim())
    if (resposta.reiniciando) {
      // migrar-workspace: a API reinicia; espera voltar e recarrega.
      preparando.value = true
      const voltou = await aguardar_api_e_recarregar()
      if (!voltou) erro.value = MENSAGEM_API_NAO_VOLTOU
      preparando.value = false
      return
    }
    falha.value = resposta.gravacao?.estado === 'falhou' ? resposta.gravacao : null
    if (!falha.value) aberto.value = false
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Não foi possível salvar o local do workspace.'
  } finally {
    salvando.value = false
  }
}

onMounted(() => {
  void definir_estado_inicial()
})
</script>
