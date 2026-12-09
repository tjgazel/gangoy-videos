<script setup lang="ts">
// Passo Ideia do wizard de novo projeto: título, lore/premissa e personagens-semente (só o nome).
import { computed, ref, watch } from 'vue'
import { analisar_documento, type AnaliseDocumento } from '../../api'

interface Ideia {
  titulo: string
  lore: string
  sementes: string[]
  documento: File | null
  pagina_inicio: string
  pagina_fim: string
  modo_documento?: ModoDocumento
  nivel_resumo?: NivelResumo
}
type ModoDocumento = 'integral' | 'resumo' | 'inspiracao'
type NivelResumo = 'essencial' | 'equilibrado' | 'detalhado'

const MODOS_DOCUMENTO: Array<{ valor: ModoDocumento; rotulo: string; ajuda: string }> = [
  { valor: 'integral', rotulo: 'Integral', ajuda: 'narra o trecho inteiro' },
  { valor: 'resumo', rotulo: 'Resumo fiel', ajuda: 'conta só os fatos relevantes, sem inventar' },
  { valor: 'inspiracao', rotulo: 'Inspiração', ajuda: 'usa o documento como base e pode adaptar' },
]
const NIVEIS_RESUMO: Array<{ valor: NivelResumo; rotulo: string }> = [
  { valor: 'essencial', rotulo: 'Essencial' },
  { valor: 'equilibrado', rotulo: 'Equilibrado' },
  { valor: 'detalhado', rotulo: 'Detalhado' },
]

const LIMITE_RECORTE = 1_000_000
const CARACTERES_POR_MINUTO = 600

// `minutos` vem do passo Técnica (minutos por episódio) para a estimativa de episódios.
const props = defineProps<{ modelValue: Ideia; minutos?: number }>()
const emit = defineEmits<{
  'update:modelValue': [valor: Ideia]
  valido: [valor: boolean]
}>()

const titulo_valido = computed(() => props.modelValue.titulo.trim().length >= 2)
// O erro só aparece depois de o usuário sair do campo ou com algo já digitado (não num campo intocado).
const titulo_tocado = ref(false)
const erro_titulo = computed(() =>
  titulo_valido.value || (!titulo_tocado.value && props.modelValue.titulo === '')
    ? []
    : ['O título deve ter pelo menos 2 caracteres.'],
)

const documento = computed(() => props.modelValue.documento)
const eh_pdf = computed(() => !!documento.value && documento.value.name.toLowerCase().endsWith('.pdf'))

// Análise do PDF (páginas, numeração, começo e tamanho de cada página).
const analise = ref<AnaliseDocumento | null>(null)
const analisando = ref(false)
const erro_analise = ref<string | null>(null)
let analise_atual = 0

watch(
  documento,
  async (arquivo) => {
    const minha = ++analise_atual
    analise.value = null
    erro_analise.value = null
    analisando.value = false
    if (!arquivo || !eh_pdf.value) return
    analisando.value = true
    try {
      const resultado = await analisar_documento(arquivo)
      if (minha === analise_atual) analise.value = resultado
    } catch (e: unknown) {
      if (minha === analise_atual) erro_analise.value = e instanceof Error ? e.message : 'Erro ao analisar o PDF.'
    } finally {
      if (minha === analise_atual) analisando.value = false
    }
  },
  { immediate: true },
)

// Mesma regra do servidor: com rótulos, a primeira página com o rótulo (o fim, a partir do início);
// sem rótulos, a posição inteira 1..N. Vazio = primeira (início) ou última (fim).
type Resolvido = { indice: number; erro: null } | { indice: null; erro: string }

function resolver(valor: string, a: AnaliseDocumento, fim: boolean, desde: number): Resolvido {
  const v = valor.trim()
  if (!v) return { indice: fim ? a.paginas - 1 : 0, erro: null }
  if (a.rotulos) {
    const i = a.rotulos.findIndex((r, k) => k >= desde && r === v)
    if (i >= 0) return { indice: i, erro: null }
    if (fim && a.rotulos.includes(v)) return { indice: null, erro: 'A página final vem antes da inicial.' }
    return { indice: null, erro: `A página "${v}" não existe no PDF.` }
  }
  if (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > a.paginas) {
    return { indice: null, erro: `A página "${v}" não existe no PDF.` }
  }
  const i = Number(v) - 1
  if (fim && i < desde) return { indice: null, erro: 'A página final vem antes da inicial.' }
  return { indice: i, erro: null }
}

const intervalo = computed(() => {
  const a = analise.value
  if (!a) return null
  const ini = resolver(props.modelValue.pagina_inicio, a, false, 0)
  if (ini.erro !== null) return { erro_inicio: ini.erro, erro_fim: null, dados: null }
  const fim = resolver(props.modelValue.pagina_fim, a, true, ini.indice)
  if (fim.erro !== null) return { erro_inicio: null, erro_fim: fim.erro, dados: null }
  const paginas = fim.indice - ini.indice + 1
  const caracteres = a.tamanhos.slice(ini.indice, fim.indice + 1).reduce((x, y) => x + y, 0) + 2 * (paginas - 1)
  if (caracteres > LIMITE_RECORTE) {
    return { erro_inicio: null, erro_fim: 'O recorte passa de 1.000.000 de caracteres. Escolha menos páginas.', dados: null }
  }
  const minutos = props.minutos && props.minutos > 0 ? props.minutos : 5
  return {
    erro_inicio: null,
    erro_fim: null,
    dados: {
      comeco_inicio: a.inicios[ini.indice] ?? '',
      comeco_fim: a.inicios[fim.indice] ?? '',
      caracteres,
      episodios: Math.max(1, Math.ceil(caracteres / (minutos * CARACTERES_POR_MINUTO))),
    },
  }
})

const erro_inicio = computed(() => (intervalo.value?.erro_inicio ? [intervalo.value.erro_inicio] : []))
const erro_fim = computed(() => (intervalo.value?.erro_fim ? [intervalo.value.erro_fim] : []))
const erro_arquivo = computed(() => (erro_analise.value ? [erro_analise.value] : []))
const intervalo_valido = computed(() => !intervalo.value || (!intervalo.value.erro_inicio && !intervalo.value.erro_fim))
const ajuda_pagina = computed(() =>
  analise.value?.numeracao === 'posicao'
    ? 'Posição da página no arquivo, não o número impresso'
    : 'Numeração do PDF (a que o leitor de PDF mostra)',
)
const resumo_total = computed(() =>
  analise.value
    ? `${analise.value.paginas} páginas · ${analise.value.numeracao === 'rotulos' ? 'numeração do PDF' : 'posição no arquivo'}`
    : '',
)

const valido = computed(() => titulo_valido.value && intervalo_valido.value)
watch(valido, (v) => emit('valido', v), { immediate: true })

function atualizar(parcial: Partial<Ideia>): void {
  emit('update:modelValue', { ...props.modelValue, ...parcial })
}

// O v-file-input entrega File, File[] ou null conforme a versão; guarda só um arquivo.
function atualizar_documento(valor: unknown): void {
  const arquivo = Array.isArray(valor) ? valor[0] : valor
  atualizar({ documento: arquivo instanceof File ? arquivo : null })
}

// Sem nomes repetidos (ignora maiúsculas e espaços nas pontas).
function atualizar_sementes(lista: unknown[]): void {
  const vistos = new Set<string>()
  const unicas: string[] = []
  for (const item of lista) {
    const nome = String(item ?? '').trim()
    const chave = nome.toLocaleLowerCase('pt-BR')
    if (!nome || vistos.has(chave)) continue
    vistos.add(chave)
    unicas.push(nome)
  }
  atualizar({ sementes: unicas })
}
</script>

<template>
  <div data-testid="passo-ideia">
    <v-text-field
      :model-value="modelValue.titulo"
      label="Título *"
      counter="80"
      maxlength="80"
      :error-messages="erro_titulo"
      data-testid="campo-titulo"
      @blur="titulo_tocado = true"
      class="mb-2"
      @update:model-value="atualizar({ titulo: String($event ?? '') })"
    />

    <v-textarea
      :model-value="modelValue.lore"
      label="Lore / premissa"
      hint="Conte o mundo, o tom e o conflito. O modelo usa isso para escrever o enredo."
      persistent-hint
      counter="2000"
      maxlength="2000"
      rows="5"
      auto-grow
      data-testid="campo-lore"
      class="mb-4"
      @update:model-value="atualizar({ lore: String($event ?? '') })"
    />

    <v-combobox
      :model-value="modelValue.sementes"
      label="Personagens (opcional)"
      hint="Digite um nome e tecle Enter. O modelo completa o visual e a voz depois."
      persistent-hint
      multiple
      chips
      closable-chips
      data-testid="campo-sementes"
      @update:model-value="atualizar_sementes"
    />

    <v-file-input
      :model-value="modelValue.documento ?? undefined"
      label="Documento com a história (opcional)"
      accept=".txt,.md,.pdf"
      hint="O modelo divide o texto em cenas sem mudar a história."
      persistent-hint
      clearable
      :loading="analisando"
      :error-messages="erro_arquivo"
      class="mt-4"
      data-testid="campo-documento"
      @update:model-value="atualizar_documento"
    />

    <template v-if="modelValue.documento">
      <v-radio-group
        :model-value="modelValue.modo_documento ?? 'resumo'"
        label="Como usar o documento"
        color="primary"
        hide-details
        class="mt-4"
        data-testid="seletor-modo-documento"
        @update:model-value="atualizar({ modo_documento: $event as ModoDocumento })"
      >
        <v-radio v-for="m in MODOS_DOCUMENTO" :key="m.valor" :value="m.valor" :label="`${m.rotulo} (${m.ajuda})`" />
      </v-radio-group>
      <v-radio-group
        v-if="(modelValue.modo_documento ?? 'resumo') === 'resumo'"
        :model-value="modelValue.nivel_resumo ?? 'equilibrado'"
        label="Nível do resumo"
        color="primary"
        inline
        hide-details
        data-testid="seletor-nivel-resumo"
        @update:model-value="atualizar({ nivel_resumo: $event as NivelResumo })"
      >
        <v-radio v-for="n in NIVEIS_RESUMO" :key="n.valor" :value="n.valor" :label="n.rotulo" />
      </v-radio-group>

      <template v-if="eh_pdf && analise">
        <p class="text-body-2 mb-2" data-testid="previa-total">{{ resumo_total }}</p>
        <div class="d-flex ga-4">
          <v-text-field
            :model-value="modelValue.pagina_inicio"
            label="Da página"
            :hint="ajuda_pagina"
            persistent-hint
            :error-messages="erro_inicio"
            data-testid="campo-pagina-inicio"
            @update:model-value="atualizar({ pagina_inicio: String($event ?? '') })"
          />
          <v-text-field
            :model-value="modelValue.pagina_fim"
            label="Até a página"
            :hint="ajuda_pagina"
            persistent-hint
            :error-messages="erro_fim"
            data-testid="campo-pagina-fim"
            @update:model-value="atualizar({ pagina_fim: String($event ?? '') })"
          />
        </div>
        <div v-if="intervalo?.dados" class="text-body-2 mt-2" data-testid="previa-intervalo">
          <div>Começa em: {{ intervalo.dados.comeco_inicio }}</div>
          <div>Termina em: {{ intervalo.dados.comeco_fim }}</div>
          <div>
            {{ intervalo.dados.caracteres }} caracteres · cerca de {{ intervalo.dados.episodios }}
            {{ intervalo.dados.episodios === 1 ? 'episódio' : 'episódios' }}
          </div>
        </div>
      </template>
    </template>
  </div>
</template>
