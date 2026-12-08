<script setup lang="ts">
// voz-provedores · 2.4 · Modal de teste cego de vozes (design D5): quatro candidatos anônimos A–D
// (2 Kokoro + 2 ElevenLabs) filtrados por gênero, faixa e pt-BR; custo das prévias pagas antes de
// gerar; "Revelar" mostra quem é quem e a escolha é salva pela função recebida (rotas existentes).
// Fechar sem escolher não altera nada.
// vozes-gratis · 4.1 (D6): três provedores; um de cada disponível, completando os quatro com os locais.
import { computed, onMounted, ref } from 'vue'
import { mdiPlay, mdiEye, mdiCheck, mdiClose } from '@mdi/js'
import { listar_catalogo_vozes } from '../../api'
import type { FaixaEtaria, VozCatalogo } from '../../api'
import { tocar_previa } from './previa_voz'

type Letra = 'A' | 'B' | 'C' | 'D'

interface Candidato {
  letra: Letra
  voz: VozCatalogo
  tocando: boolean
  erro: string
}

const props = defineProps<{
  papel: 'narrador' | 'personagem'
  nome?: string
  genero?: 'feminino' | 'masculino' | null
  faixa?: FaixaEtaria | null
  salvar_voz: (voz: string) => Promise<void>
}>()

const emit = defineEmits<{ (e: 'fechar'): void }>()

const MAX_FRASE = 300
const FRASE_PADRAO =
  'Olá! Esta é a minha voz. Vou contar esta história com calma, do começo ao fim, e espero que você goste de ouvir.'
const LETRAS: Letra[] = ['A', 'B', 'C', 'D']

const aberto = ref(true)
const frase = ref(FRASE_PADRAO)
const candidatos = ref<Candidato[]>([])
const avisos = ref<string[]>([])
const erro = ref<string | null>(null)
const carregando = ref(true)
const revelado = ref(false)
const salvando = ref(false)
// Confirmação do custo das prévias pagas; vale para a frase confirmada (mudar a frase muda o custo).
const frase_confirmada = ref<string | null>(null)

const titulo = computed(() => (props.papel === 'narrador' ? 'Narrador' : props.nome || 'Personagem'))

// Idioma: pt-BR explícito; voz ElevenLabs sem idioma é multilíngue e fala português.
function fala_portugues(v: VozCatalogo): boolean {
  if (!v.idioma) return v.provedor === 'eleven'
  return /^pt|portug/i.test(v.idioma)
}

function embaralhar<T>(lista: T[]): T[] {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

// Kokoro: uma original e uma derivada (mistura/ajuste) quando houver; depois o que sobrar.
function ordenar_kokoro(lista: VozCatalogo[]): VozCatalogo[] {
  const original = lista.find((v) => v.origem === 'original')
  const derivada = lista.find((v) => v.origem !== 'original')
  const primeiras = [original, derivada].filter((v): v is VozCatalogo => !!v)
  return [...primeiras, ...lista.filter((v) => !primeiras.includes(v))]
}

// Avisa quando o ElevenLabs entra com vozes marcadas em outro idioma (preenchido em escolher_candidatos).
let eleven_outro_idioma = false

function escolher_candidatos(vozes: VozCatalogo[]): VozCatalogo[] {
  const faixa = props.faixa ?? 'adulto'
  const do_papel = vozes.filter(
    (v) => (!props.genero || v.genero === props.genero) && (v.faixa_etaria ?? 'adulto') === faixa,
  )
  const filtradas = do_papel.filter(fala_portugues)
  const kokoro = ordenar_kokoro(filtradas.filter((v) => v.provedor === 'kokoro'))
  const voxcpm = filtradas.filter((v) => v.provedor === 'voxcpm')
  let eleven = filtradas.filter((v) => v.provedor === 'eleven')
  // As vozes prontas do ElevenLabs vêm marcadas em inglês, mas o modelo multilíngue fala
  // português com qualquer uma: sem nenhuma em português, usa as do papel em outro idioma.
  eleven_outro_idioma = false
  if (eleven.length === 0) {
    eleven = do_papel.filter((v) => v.provedor === 'eleven')
    eleven_outro_idioma = eleven.length > 0
  }
  // Rodízio Kokoro → VoxCPM2 → ElevenLabs: um de cada provedor com vozes e, nas vagas que sobram,
  // os locais vêm primeiro (3 provedores: K, V, E, K; só Kokoro e ElevenLabs: K, E, K, E).
  const filas = [kokoro, voxcpm, eleven].map((l) => [...l])
  const escolhidas: VozCatalogo[] = []
  while (escolhidas.length < 4 && filas.some((f) => f.length > 0)) {
    for (const fila of filas) {
      const v = fila.shift()
      if (v && escolhidas.length < 4) escolhidas.push(v)
    }
  }
  return escolhidas
}

async function carregar(): Promise<void> {
  carregando.value = true
  erro.value = null
  try {
    const catalogo = await listar_catalogo_vozes()
    const escolhidas = escolher_candidatos(catalogo.vozes)
    const lista_avisos = [...catalogo.avisos]
    if (eleven_outro_idioma && escolhidas.some((v) => v.provedor === 'eleven')) {
      lista_avisos.push(
        'Sem vozes ElevenLabs marcadas como português: o teste usa vozes de outro idioma, que falam português pelo modelo multilíngue e podem ter sotaque.',
      )
    }
    // O VoxCPM2 fora do ar já chega como aviso do catálogo; aqui só a falta de vozes para o papel.
    for (const [provedor, nome] of [['kokoro', 'Kokoro'], ['eleven', 'ElevenLabs']] as const) {
      if (escolhidas.length > 0 && !escolhidas.some((v) => v.provedor === provedor)) {
        lista_avisos.push(`Sem vozes ${nome} disponíveis para este papel: o teste compara só os outros provedores.`)
      }
    }
    avisos.value = lista_avisos
    candidatos.value = embaralhar(escolhidas).map((voz, i) => ({ letra: LETRAS[i], voz, tocando: false, erro: '' }))
  } catch (e: unknown) {
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível carregar as vozes.'
  } finally {
    carregando.value = false
  }
}

onMounted(carregar)

function atualizar_frase(v: unknown): void {
  frase.value = String(v ?? '').slice(0, MAX_FRASE)
}

// Créditos = caracteres da frase × custo por caractere de cada voz paga.
const custo_creditos = computed(() =>
  Math.ceil(
    candidatos.value
      .filter((c) => c.voz.provedor === 'eleven')
      .reduce((total, c) => total + frase.value.length * c.voz.custo_creditos_por_caractere, 0),
  ),
)
const tem_pagas = computed(() => custo_creditos.value > 0)
const custo_confirmado = computed(() => !tem_pagas.value || frase_confirmada.value === frase.value)
const frase_vazia = computed(() => frase.value.trim() === '')

function confirmar_custo(): void {
  frase_confirmada.value = frase.value
}

async function ouvir(c: Candidato): Promise<void> {
  // Nenhuma prévia (paga ou não, para não revelar o provedor) antes de confirmar o custo.
  if (c.tocando || !custo_confirmado.value || frase_vazia.value) return
  c.tocando = true
  c.erro = ''
  try {
    await tocar_previa(c.voz.id, frase.value)
  } catch (e: unknown) {
    c.erro = e instanceof Error && e.message ? e.message : 'Não foi possível tocar a prévia.'
  } finally {
    c.tocando = false
  }
}

function revelar(): void {
  revelado.value = true
}

async function escolher(c: Candidato): Promise<void> {
  if (salvando.value) return
  salvando.value = true
  erro.value = null
  try {
    await props.salvar_voz(c.voz.id)
    fechar()
  } catch (e: unknown) {
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível salvar a voz.'
  } finally {
    salvando.value = false
  }
}

function fechar(): void {
  aberto.value = false
  emit('fechar')
}

function nome_provedor(c: Candidato): string {
  if (c.voz.provedor === 'kokoro') return 'Local (Kokoro)'
  return c.voz.provedor === 'voxcpm' ? 'Local (VoxCPM2)' : 'ElevenLabs'
}
</script>

<template>
  <v-dialog :model-value="aberto" max-width="760" persistent>
    <v-card data-testid="modal-teste-cego">
      <v-card-title class="d-flex justify-space-between align-center">
        <span>Teste cego de vozes · {{ titulo }}</span>
        <v-btn variant="text" icon aria-label="Fechar sem salvar" data-testid="btn-fechar" @click="fechar">
          <v-icon :icon="mdiClose" />
        </v-btn>
      </v-card-title>

      <v-card-text class="pt-0">
        <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-3" data-testid="erro-teste-cego">
          {{ erro }}
        </v-alert>
        <v-alert
          v-for="(aviso, i) in avisos"
          :key="i"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-3"
          data-testid="aviso-provedor"
        >
          {{ aviso }}
        </v-alert>

        <v-textarea
          :model-value="frase"
          label="Frase do teste"
          :counter="MAX_FRASE"
          :maxlength="MAX_FRASE"
          rows="2"
          auto-grow
          variant="outlined"
          density="comfortable"
          :disabled="carregando"
          data-testid="frase-teste-cego"
          @update:model-value="atualizar_frase"
        />

        <div v-if="tem_pagas" class="d-flex align-center flex-wrap ga-3 mb-3" data-testid="custo-previas">
          <span class="text-body-2">
            Custo estimado das prévias pagas: <strong>{{ custo_creditos }} créditos</strong>
            ({{ frase.length }} caracteres por prévia).
          </span>
          <v-btn
            v-if="!custo_confirmado"
            size="small"
            color="warning"
            variant="tonal"
            data-testid="btn-confirmar-custo"
            @click="confirmar_custo"
          >
            Confirmar custo e liberar prévias
          </v-btn>
          <v-chip v-else size="small" color="success" variant="tonal">Custo confirmado</v-chip>
        </div>

        <v-progress-linear v-if="carregando" indeterminate color="primary" data-testid="carregando-teste-cego" />

        <template v-else>
          <div v-if="candidatos.length === 0" class="text-body-2 text-medium-emphasis" data-testid="sem-candidatos">
            Nenhuma voz disponível para este gênero e faixa etária.
          </div>

          <v-row dense class="ma-0">
            <v-col v-for="c in candidatos" :key="c.letra" cols="12" sm="6" md="3">
              <v-card variant="outlined" class="pa-3 d-flex flex-column h-100" data-testid="candidato-teste-cego">
                <div class="text-h6 text-center mb-2" data-testid="letra-candidato">{{ c.letra }}</div>

                <v-btn
                  :disabled="!custo_confirmado || frase_vazia"
                  :loading="c.tocando"
                  color="primary"
                  variant="tonal"
                  class="mx-auto mb-2"
                  data-testid="player-cego"
                  @click="ouvir(c)"
                >
                  <v-icon :icon="mdiPlay" class="mr-1" />
                  Ouvir
                </v-btn>

                <div v-if="c.erro" class="text-caption text-error text-center mb-2" data-testid="erro-player">
                  {{ c.erro }}
                </div>

                <template v-if="revelado">
                  <div class="text-caption text-center mt-1" data-testid="nome-revelado">
                    <strong>{{ c.voz.nome }}</strong><br />
                    {{ nome_provedor(c) }}
                  </div>
                  <v-btn
                    color="success"
                    variant="tonal"
                    size="small"
                    class="mx-auto mt-2"
                    :loading="salvando"
                    data-testid="btn-escolher"
                    @click="escolher(c)"
                  >
                    <v-icon :icon="mdiCheck" class="mr-1" />
                    Escolher
                  </v-btn>
                </template>
              </v-card>
            </v-col>
          </v-row>

          <div v-if="!revelado && candidatos.length > 0" class="text-center mt-4">
            <v-btn color="primary" variant="tonal" data-testid="btn-revelar" @click="revelar">
              <v-icon :icon="mdiEye" class="mr-2" />
              Revelar
            </v-btn>
          </div>
        </template>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
