<script setup lang="ts">
// vozes-gratis · 4.2 · Diálogo "Criar voz" (design D3; spec voz-local-voxcpm, "Vozes próprias" e
// "Autorização e exclusão"). Duas abas:
// - Desenhar: descreve, ouve a prévia (sem salvar) e salva com a ÚLTIMA semente ouvida, para a voz
//   salva soar igual ao que foi ouvido. "Outra variação" pede prévia sem semente (o backend sorteia).
// - Clonar: envia um áudio de 5 a 30 s; só com a confirmação de autorização.
// Ao salvar, emite `salva` (quem abriu recarrega o catálogo) e `fechar`.
import { computed, ref } from 'vue'
import { criar_voz_desenhada, clonar_voz, previa_voz_desenhada } from '../../api'
import type { VozLocalApi } from '../../api'

type Aba = 'desenhar' | 'clonar'
type Genero = 'feminino' | 'masculino'
type Faixa = 'crianca' | 'adulto' | 'idoso'

const emit = defineEmits<{
  (e: 'salva', voz: VozLocalApi): void
  (e: 'fechar'): void
}>()

const FRASE_PADRAO = 'Olá! Esta é a minha voz. Vou contar esta história com calma, do começo ao fim.'
const GENEROS = [
  { title: 'Feminino', value: 'feminino' },
  { title: 'Masculino', value: 'masculino' },
]
const FAIXAS = [
  { title: 'Criança', value: 'crianca' },
  { title: 'Adulto', value: 'adulto' },
  { title: 'Idoso', value: 'idoso' },
]

const aba = ref<Aba>('desenhar')
const erro = ref<string | null>(null)
const ocupado = ref(false)

// Desenhar
const nome_desenhada = ref('')
const descricao = ref('')
const genero_desenhada = ref<Genero | null>(null)
const faixa_desenhada = ref<Faixa | null>('adulto')
const frase = ref(FRASE_PADRAO)
// Última prévia ouvida: vale só para a descrição com que foi gerada.
const ouvida = ref<{ descricao: string; semente: number; audio: string } | null>(null)

const descricao_limpa = computed(() => descricao.value.trim())
const ouvida_vale = computed(() => !!ouvida.value && ouvida.value.descricao === descricao_limpa.value)
const pode_ouvir = computed(() => !ocupado.value && descricao_limpa.value !== '')
const pode_salvar_desenhada = computed(() => !ocupado.value && nome_desenhada.value.trim() !== '' && ouvida_vale.value)

// Clonar
const nome_clonada = ref('')
const arquivo = ref<File | File[] | null>(null)
const transcricao = ref('')
const genero_clonada = ref<Genero | null>(null)
const faixa_clonada = ref<Faixa | null>('adulto')
const autorizado = ref(false)

const arquivo_escolhido = computed<File | null>(() =>
  Array.isArray(arquivo.value) ? (arquivo.value[0] ?? null) : arquivo.value,
)
const pode_enviar = computed(
  () => !ocupado.value && autorizado.value && nome_clonada.value.trim() !== '' && !!arquivo_escolhido.value,
)

function mensagem_de(e: unknown, padrao: string): string {
  if (!(e instanceof Error) || !e.message) return padrao
  const sugestao = (e as { sugestao?: string }).sugestao
  return sugestao ? `${e.message} ${sugestao}` : e.message
}

// Sem semente = variação nova; com a semente ouvida = repetir a mesma voz (ex.: com outra frase).
async function pedir_previa(nova_variacao: boolean): Promise<void> {
  if (!pode_ouvir.value) return
  ocupado.value = true
  erro.value = null
  const texto = frase.value.trim()
  const semente = !nova_variacao && ouvida_vale.value ? ouvida.value!.semente : undefined
  try {
    const r = await previa_voz_desenhada({
      descricao: descricao_limpa.value,
      ...(texto ? { texto } : {}),
      ...(semente !== undefined ? { semente } : {}),
    })
    ouvida.value = { descricao: descricao_limpa.value, semente: r.semente, audio: `data:audio/wav;base64,${r.wav_base64}` }
  } catch (e: unknown) {
    erro.value = mensagem_de(e, 'Não foi possível gerar a prévia da voz.')
  } finally {
    ocupado.value = false
  }
}

async function salvar_desenhada(): Promise<void> {
  if (!pode_salvar_desenhada.value || !ouvida.value) return
  ocupado.value = true
  erro.value = null
  try {
    const voz = await criar_voz_desenhada({
      nome: nome_desenhada.value.trim(),
      descricao: ouvida.value.descricao,
      semente: ouvida.value.semente,
      genero: genero_desenhada.value,
      faixa_etaria: faixa_desenhada.value,
    })
    emit('salva', voz)
    emit('fechar')
  } catch (e: unknown) {
    erro.value = mensagem_de(e, 'Não foi possível salvar a voz.')
  } finally {
    ocupado.value = false
  }
}

async function enviar_clonada(): Promise<void> {
  const audio = arquivo_escolhido.value
  if (!pode_enviar.value || !audio) return
  ocupado.value = true
  erro.value = null
  try {
    const voz = await clonar_voz(audio, {
      nome: nome_clonada.value.trim(),
      autorizacao: true,
      transcricao: transcricao.value.trim() || undefined,
      genero: genero_clonada.value,
      faixa_etaria: faixa_clonada.value,
    })
    emit('salva', voz)
    emit('fechar')
  } catch (e: unknown) {
    erro.value = mensagem_de(e, 'Não foi possível clonar a voz.')
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="true" max-width="680" persistent>
    <v-card data-testid="modal-criar-voz">
      <v-card-title class="d-flex justify-space-between align-center">
        <span>Criar voz</span>
        <v-btn variant="text" size="small" :disabled="ocupado" data-testid="btn-fechar-criar-voz" @click="emit('fechar')">
          Fechar
        </v-btn>
      </v-card-title>

      <v-tabs v-model="aba" density="compact" class="px-4">
        <v-tab value="desenhar" data-testid="aba-desenhar">Desenhar</v-tab>
        <v-tab value="clonar" data-testid="aba-clonar">Clonar</v-tab>
      </v-tabs>

      <v-card-text>
        <div v-if="aba === 'desenhar'" class="d-flex flex-column ga-2">
          <v-alert type="info" variant="tonal" density="compact" data-testid="ajuda-desenhar">
            Descreva com clareza, por exemplo 'voz feminina suave e acolhedora, narradora de documentário'.
            Se não gostar, peça outra variação. Evite 'grave' para voz de mulher.
          </v-alert>
          <v-text-field v-model="nome_desenhada" label="Nome" density="compact" hide-details data-testid="nome-voz-desenhada" />
          <v-textarea v-model="descricao" label="Descrição da voz" rows="2" auto-grow density="compact" hide-details data-testid="descricao-voz" />
          <div class="d-flex ga-2">
            <v-select v-model="genero_desenhada" :items="GENEROS" label="Gênero" clearable density="compact" hide-details />
            <v-select v-model="faixa_desenhada" :items="FAIXAS" label="Faixa etária" density="compact" hide-details />
          </div>
          <v-text-field v-model="frase" label="Frase de teste" maxlength="300" density="compact" hide-details data-testid="frase-voz" />
          <div class="d-flex align-center ga-2">
            <v-btn variant="tonal" :disabled="!pode_ouvir" :loading="ocupado" data-testid="btn-ouvir" @click="pedir_previa(false)">
              Ouvir
            </v-btn>
            <v-btn variant="text" :disabled="!pode_ouvir || !ouvida" data-testid="btn-outra-variacao" @click="pedir_previa(true)">
              Outra variação
            </v-btn>
            <span v-if="ouvida" class="text-caption text-medium-emphasis" data-testid="semente-previa">
              Semente {{ ouvida.semente }}
            </span>
          </div>
          <audio v-if="ouvida" :key="ouvida.audio" :src="ouvida.audio" controls autoplay data-testid="audio-previa" />
        </div>

        <div v-else class="d-flex flex-column ga-2">
          <v-alert type="info" variant="tonal" density="compact">
            Envie um áudio de 5 a 30 segundos com uma só pessoa falando, sem música. A transcrição é opcional.
          </v-alert>
          <v-text-field v-model="nome_clonada" label="Nome" density="compact" hide-details data-testid="nome-voz-clonada" />
          <v-file-input v-model="arquivo" label="Áudio de referência" accept="audio/*" density="compact" hide-details data-testid="arquivo-voz" />
          <v-textarea v-model="transcricao" label="Transcrição (opcional)" rows="2" auto-grow density="compact" hide-details data-testid="transcricao-voz" />
          <div class="d-flex ga-2">
            <v-select v-model="genero_clonada" :items="GENEROS" label="Gênero" clearable density="compact" hide-details />
            <v-select v-model="faixa_clonada" :items="FAIXAS" label="Faixa etária" density="compact" hide-details />
          </div>
          <v-checkbox v-model="autorizado" label="Tenho autorização para usar esta voz" density="compact" hide-details data-testid="autorizacao-voz" />
        </div>

        <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mt-3" data-testid="erro-criar-voz">
          {{ erro }}
        </v-alert>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn
          v-if="aba === 'desenhar'"
          color="primary"
          variant="flat"
          :disabled="!pode_salvar_desenhada"
          data-testid="btn-salvar-desenhada"
          @click="salvar_desenhada"
        >
          Salvar
        </v-btn>
        <v-btn
          v-else
          color="primary"
          variant="flat"
          :disabled="!pode_enviar"
          :loading="ocupado"
          data-testid="btn-enviar-clonada"
          @click="enviar_clonada"
        >
          Enviar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
