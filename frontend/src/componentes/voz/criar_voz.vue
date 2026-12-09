<script setup lang="ts">
// vozes-gratis · 4.2 · Diálogo "Criar voz" (design D3; spec voz-local-voxcpm, "Vozes próprias" e
// "Autorização e exclusão"). Duas abas:
// - Desenhar: descreve e gera 3 variações (A, B e C, sementes sorteadas pelo backend) para ouvir lado
//   a lado; salva com a semente da escolhida, para a voz salva soar igual ao que foi ouvido (vozes-padrao
//   4.7). Com a mesma descrição, gerar de novo (ex.: outra frase) repete as sementes; "Outras variações"
//   sorteia três novas.
// - Clonar: envia um áudio de 5 a 30 s; só com a confirmação de autorização.
// Ao salvar, emite `salva` (quem abriu recarrega o catálogo) e `fechar`.
// vozes-padrao · 4.10 · O VoxCPM2 só acerta idade e gênero em inglês: a 1ª prévia manda o `modelo` do
// Ollama do projeto aberto e o backend traduz; B, C, as próximas gerações e o salvar usam a
// `descricao_modelo` devolvida (um só pedido ao Ollama, e o som salvo é o ouvido).
// vozes-padrao · 4.11 · Fora de um projeto (tela Sistema), ou com projeto sem `modelo`, o modal lista os
// modelos do Ollama (o 1º já escolhido) para traduzir; sem Ollama ou sem modelos, avisa para escrever em inglês.
import { computed, onMounted, ref } from 'vue'
import { criar_voz_desenhada, clonar_voz, listar_modelos_ollama, previa_voz_desenhada } from '../../api'
import type { VozLocalApi } from '../../api'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

type Aba = 'desenhar' | 'clonar'
type Genero = 'feminino' | 'masculino'
type Faixa = 'crianca' | 'adulto' | 'idoso'

// `escolher_modelo` (tela Sistema): sempre mostra "Modelo para traduzir", mesmo com um projeto aberto.
// voz-exclusiva-personagem · 5.2 · `genero_inicial` e `faixa_inicial` (cartão do personagem) preenchem
// gênero e faixa das duas abas ao abrir.
const props = defineProps<{ escolher_modelo?: boolean; genero_inicial?: Genero | null; faixa_inicial?: Faixa | null }>()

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
const genero_desenhada = ref<Genero | null>(props.genero_inicial ?? null)
const faixa_desenhada = ref<Faixa | null>(props.faixa_inicial ?? 'adulto')
const frase = ref(FRASE_PADRAO)
// Últimas variações geradas: valem só para a descrição com que foram geradas.
const LETRAS = ['A', 'B', 'C'] as const
type Variacao = { semente: number; audio: string }
// `descricao` = a digitada (compara se mudou); `descricao_modelo` = a enviada ao VoxCPM2 (salva com a voz).
const variacoes = ref<{ descricao: string; descricao_modelo: string | null; itens: Variacao[] } | null>(null)
const projeto_atual = useProjetoAtualStore()
const modelo_projeto = computed(() => projeto_atual.projeto?.modelo?.trim() || '')
// Só usados sem modelo do projeto: `null` = ainda carregando (nem campo nem aviso).
const modelos_ollama = ref<string[] | null>(null)
const modelo_escolhido = ref<string | null>(null)
const usa_campo_modelo = computed(() => props.escolher_modelo || !modelo_projeto.value)
const modelo_traducao = computed(() => (usa_campo_modelo.value ? modelo_escolhido.value : modelo_projeto.value) || '')
onMounted(async () => {
  if (!usa_campo_modelo.value) return
  try {
    modelos_ollama.value = (await listar_modelos_ollama()).map((m) => m.nome)
  } catch {
    modelos_ollama.value = []
  }
  const lista = modelos_ollama.value
  modelo_escolhido.value = lista.includes(modelo_projeto.value) ? modelo_projeto.value : (lista[0] ?? null)
})
const escolhida = ref(0)
const ouvida = computed<Variacao | null>(() => variacoes.value?.itens[escolhida.value] ?? null)

const descricao_limpa = computed(() => descricao.value.trim())
const ouvida_vale = computed(() => !!ouvida.value && variacoes.value?.descricao === descricao_limpa.value)
const pode_ouvir = computed(() => !ocupado.value && descricao_limpa.value !== '')
const pode_salvar_desenhada = computed(() => !ocupado.value && nome_desenhada.value.trim() !== '' && ouvida_vale.value)

// Clonar
const nome_clonada = ref('')
const arquivo = ref<File | File[] | null>(null)
const transcricao = ref('')
const genero_clonada = ref<Genero | null>(props.genero_inicial ?? null)
const faixa_clonada = ref<Faixa | null>(props.faixa_inicial ?? 'adulto')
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

// Três prévias em sequência (o motor atende uma por vez); cada uma aparece assim que fica pronta.
// Sem semente = variação nova; com as sementes já geradas = as mesmas vozes (ex.: com outra frase).
async function pedir_previa(novas: boolean): Promise<void> {
  if (!pode_ouvir.value) return
  ocupado.value = true
  erro.value = null
  const texto = frase.value.trim()
  const descricao_atual = descricao_limpa.value
  const mesma = variacoes.value?.descricao === descricao_atual
  const repetir = !novas && mesma ? variacoes.value!.itens.map((v) => v.semente) : []
  const manter = repetir.length > 0 ? escolhida.value : 0
  const ja_traduzida = mesma ? (variacoes.value!.descricao_modelo ?? null) : null
  variacoes.value = { descricao: descricao_atual, descricao_modelo: ja_traduzida, itens: [] }
  escolhida.value = manter
  const modelo = modelo_traducao.value
  try {
    for (let i = 0; i < LETRAS.length; i++) {
      const semente = repetir[i]
      const r = await previa_voz_desenhada({
        descricao: variacoes.value.descricao_modelo ?? descricao_atual,
        ...(texto ? { texto } : {}),
        ...(semente !== undefined ? { semente } : {}),
        ...(modelo ? { modelo } : {}),
      })
      variacoes.value.descricao_modelo = r.descricao_modelo
      variacoes.value.itens.push({ semente: r.semente, audio: `data:audio/wav;base64,${r.wav_base64}` })
    }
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
      descricao: variacoes.value!.descricao_modelo ?? variacoes.value!.descricao,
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
          <template v-if="usa_campo_modelo && modelos_ollama">
            <v-select
              v-if="modelos_ollama.length > 0"
              v-model="modelo_escolhido"
              :items="modelos_ollama"
              label="Modelo para traduzir"
              density="compact"
              hide-details
              data-testid="modelo-traducao"
            />
            <span v-else class="text-caption text-medium-emphasis" data-testid="aviso-sem-ollama">
              Sem Ollama: escreva a descrição em inglês.
            </span>
          </template>
          <div class="d-flex ga-2">
            <v-select v-model="genero_desenhada" :items="GENEROS" label="Gênero" clearable density="compact" hide-details />
            <v-select v-model="faixa_desenhada" :items="FAIXAS" label="Faixa etária" density="compact" hide-details />
          </div>
          <v-text-field v-model="frase" label="Frase de teste" maxlength="300" density="compact" hide-details data-testid="frase-voz" />
          <div class="d-flex align-center ga-2">
            <v-btn variant="tonal" :disabled="!pode_ouvir" :loading="ocupado" data-testid="btn-ouvir" @click="pedir_previa(false)">
              Gerar 3 variações
            </v-btn>
            <v-btn variant="text" :disabled="!pode_ouvir || !ouvida_vale" data-testid="btn-outra-variacao" @click="pedir_previa(true)">
              Outras variações
            </v-btn>
          </div>
          <v-radio-group v-if="variacoes && variacoes.itens.length > 0" v-model="escolhida" hide-details density="compact" data-testid="variacoes">
            <div
              v-for="(v, i) in variacoes.itens"
              :key="v.audio"
              class="d-flex align-center ga-2"
              :data-testid="`variacao-${LETRAS[i]}`"
            >
              <v-radio :value="i" :label="LETRAS[i]" :data-testid="`escolher-variacao-${LETRAS[i]}`" />
              <audio :src="v.audio" controls :data-testid="`audio-variacao-${LETRAS[i]}`" />
              <span class="text-caption text-medium-emphasis">Semente {{ v.semente }}</span>
            </div>
          </v-radio-group>
          <span
            v-if="variacoes?.descricao_modelo && variacoes.descricao_modelo !== variacoes.descricao"
            class="text-caption text-medium-emphasis"
            data-testid="descricao-modelo"
          >
            Enviado ao modelo: {{ variacoes.descricao_modelo }}
          </span>
          <span v-if="ocupado && variacoes" class="text-caption text-medium-emphasis">
            Gerando variação {{ Math.min(variacoes.itens.length + 1, 3) }} de 3…
          </span>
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
