<!-- migrar-workspace · Seção Workspace da tela Sistema: caminho atual, mover e abrir
     um workspace existente. Depois da troca a API reinicia; a tela espera e recarrega. -->
<template>
  <section data-testid="secao-workspace">
    <h2 class="text-h6 font-weight-semibold mb-2">Workspace</h2>
    <p class="text-body-2 mb-1">Pasta atual:</p>
    <p class="mono break-word mb-4" data-testid="caminho-workspace">{{ atual ?? '—' }}</p>

    <div v-if="reiniciando" class="text-body-2 mb-2" data-testid="aviso-reinicio">
      {{ espera_esgotada ? MENSAGEM_API_NAO_VOLTOU : 'O app está reiniciando para usar o novo workspace…' }}
    </div>

    <div class="d-flex flex-wrap ga-2 mb-3">
      <v-btn
        variant="outlined"
        :disabled="trocando"
        :loading="trocando && acao === 'mover'"
        data-testid="btn-mover-workspace"
        @click="iniciar('mover')"
      >
        {{ trocando && acao === 'mover' ? 'Movendo…' : 'Mover workspace' }}
      </v-btn>
      <v-btn
        variant="outlined"
        :disabled="trocando"
        :loading="trocando && acao === 'abrir'"
        data-testid="btn-abrir-workspace"
        @click="iniciar('abrir')"
      >
        Abrir workspace existente
      </v-btn>
    </div>

    <div v-if="campo_aberto" class="d-flex ga-2 align-start mb-3" data-testid="campo-caminho">
      <v-text-field
        v-model="caminho_digitado"
        label="Caminho do workspace"
        variant="outlined"
        density="comfortable"
        hide-details
        data-testid="entrada-caminho-workspace"
      />
      <v-btn color="primary" :disabled="trocando" data-testid="btn-confirmar-caminho" @click="confirmar_digitado">
        Confirmar
      </v-btn>
    </div>

    <v-alert v-if="erro" type="error" density="compact" class="mb-2" data-testid="erro-workspace">
      <div>{{ erro }}</div>
      <div v-if="sugestao" class="mt-1">{{ sugestao }}</div>
    </v-alert>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { abrir_workspace, mover_workspace, obter_workspace } from '../../api'
import { aguardar_api_e_recarregar, MENSAGEM_API_NAO_VOLTOU, type OpcoesAguardarApi } from '../../aguardar_api'

// `espera` permite injetar relógio/recarregar nos testes.
const props = defineProps<{ espera?: OpcoesAguardarApi }>()

type Acao = 'mover' | 'abrir'

const atual = ref<string | null>(null)
const trocando = ref(false)
const reiniciando = ref(false)
const espera_esgotada = ref(false)
const acao = ref<Acao>('mover')
const campo_aberto = ref(false)
const caminho_digitado = ref('')
const erro = ref('')
const sugestao = ref('')

const ponte = window.gangoy

async function carregar(): Promise<void> {
  try {
    atual.value = (await obter_workspace()).caminho
  } catch {
    /* sem o caminho a seção segue com o traço */
  }
}

async function iniciar(a: Acao): Promise<void> {
  erro.value = ''
  sugestao.value = ''
  acao.value = a
  if (!ponte?.escolherPastaWorkspace) {
    // Navegador puro: sem seletor nativo, pede o caminho em texto.
    campo_aberto.value = true
    return
  }
  let pasta: string | null = null
  try {
    pasta = await ponte.escolherPastaWorkspace()
  } catch {
    campo_aberto.value = true
    return
  }
  if (pasta) await executar(pasta)
}

async function confirmar_digitado(): Promise<void> {
  const caminho = caminho_digitado.value.trim()
  if (!caminho) {
    erro.value = 'Informe o caminho do workspace.'
    return
  }
  await executar(caminho)
}

async function executar(caminho: string): Promise<void> {
  if (acao.value === 'mover') {
    const ok = confirm(
      'Os projetos serão copiados para a pasta nova e a antiga será apagada depois que o app reiniciar.',
    )
    if (!ok) return
  }
  trocando.value = true
  erro.value = ''
  sugestao.value = ''
  try {
    const resposta = await (acao.value === 'mover' ? mover_workspace(caminho) : abrir_workspace(caminho))
    if (resposta.reiniciando) {
      reiniciando.value = true
      espera_esgotada.value = !(await aguardar_api_e_recarregar(props.espera))
    }
  } catch (e) {
    erro.value = e instanceof Error ? e.message : 'Não foi possível trocar o workspace.'
    sugestao.value = (e as { sugestao?: string }).sugestao ?? ''
  } finally {
    trocando.value = false
  }
}

onMounted(() => {
  void carregar()
})
</script>
