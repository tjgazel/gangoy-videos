<script setup lang="ts">
// Etapa de personagens editável (projetos-e-cast · 5.3): três seções (Personagens, Objetos, Cenários), cada
// uma com cards (salvar pelo PATCH) e "Adicionar" para criar pelo nome (personagem: gênero opcional). Edições sobrevivem à re-geração
// do enredo porque o backend só cria personagens novos.
import { onMounted, ref, watch } from 'vue'
import { mdiPlus } from '@mdi/js'
import { atualizar_personagem, criar_personagem, listar_vozes, uso_vozes, type UsoVoz, type Voz } from '../../api'
import EstadoTela from '../../componentes/base/estado_tela.vue'
import CardPersonagem, { type AlteracoesPersonagem } from '../../componentes/projeto/card_personagem.vue'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

const projeto_atual = useProjetoAtualStore()
const vozes = ref<Voz[]>([])
const uso = ref<UsoVoz[]>([])

async function recarregar_uso(): Promise<void> {
  const alvo = projeto_atual.id
  if (!alvo) return
  try {
    uso.value = await uso_vozes(alvo)
  } catch {
    uso.value = [] // informativo: sem o uso, os seletores ficam sem marcador e sem alerta
  }
}

// A store pode estar velha (ex.: um enredo gerado com a página em outra etapa completou o cast).
watch(
  () => projeto_atual.id,
  (id) => {
    if (id) void projeto_atual.recarregar_personagens()
  },
  { immediate: true },
)

async function recarregar_vozes(): Promise<void> {
  try {
    vozes.value = await listar_vozes()
  } catch {
    vozes.value = [] // a lista de vozes é informativa: sem ela o seletor fica desabilitado
  }
}

onMounted(async () => {
  await recarregar_vozes()
  await recarregar_uso()
})

type Tipo = 'personagem' | 'objeto' | 'cenario'
const SECOES: { tipo: Tipo; chave: string; titulo: string; botao: string; vazio: string; rotulo: string }[] = [
  { tipo: 'personagem', chave: 'personagens', titulo: 'Personagens', botao: 'personagem', vazio: 'Nenhum personagem neste projeto ainda. Use Adicionar para criar o primeiro.', rotulo: 'Nome do personagem' },
  { tipo: 'objeto', chave: 'objetos', titulo: 'Objetos', botao: 'objeto', vazio: 'Nenhum objeto ainda.', rotulo: 'Nome do objeto' },
  { tipo: 'cenario', chave: 'cenarios', titulo: 'Cenários', botao: 'cenario', vazio: 'Nenhum cenário ainda.', rotulo: 'Nome do cenário' },
]

function fichas_do_tipo(tipo: Tipo) {
  return projeto_atual.fichas.filter((f) => (f.tipo ?? 'personagem') === tipo)
}

const adicionando = ref<Tipo | null>(null)
const novo_nome = ref('')
const novo_genero = ref<'feminino' | 'masculino' | null>(null)
const criando = ref(false)
const erro_criar = ref<string | null>(null)

const generos = [
  { valor: 'feminino', titulo: 'Feminino' },
  { valor: 'masculino', titulo: 'Masculino' },
  { valor: null, titulo: 'Não definido' },
]

function abrir_adicionar(tipo: Tipo): void {
  adicionando.value = tipo
  novo_nome.value = ''
  novo_genero.value = null
  erro_criar.value = null
}

function cancelar(): void {
  adicionando.value = null
  erro_criar.value = null
}

async function confirmar(): Promise<void> {
  const nome = novo_nome.value.trim()
  const id = projeto_atual.id
  const tipo = adicionando.value
  if (!nome || !id || !tipo || criando.value) return
  criando.value = true
  erro_criar.value = null
  try {
    if (tipo === 'personagem') {
      await criar_personagem(id, novo_genero.value ? { nome, genero: novo_genero.value } : { nome })
    } else {
      await criar_personagem(id, { nome, tipo })
    }
    await projeto_atual.recarregar_personagens()
    adicionando.value = null
  } catch (e: unknown) {
    erro_criar.value = e instanceof Error && e.message ? e.message : 'Não foi possível criar a ficha.'
  } finally {
    criando.value = false
  }
}

async function salvar(id: string, alteracoes: AlteracoesPersonagem): Promise<void> {
  await atualizar_personagem(id, alteracoes)
  await projeto_atual.recarregar_personagens()
  await recarregar_uso()
}
</script>

<template>
  <section data-testid="etapa-personagens">
    <div v-for="s in SECOES" :key="s.tipo" class="mb-6" :data-testid="`secao-${s.chave}`">
      <div class="d-flex align-center mb-3">
        <h2 class="text-h6 flex-grow-1">{{ s.titulo }}</h2>
        <v-btn
          v-if="adicionando !== s.tipo"
          color="primary"
          :prepend-icon="mdiPlus"
          :data-testid="`${s.botao}-adicionar`"
          @click="abrir_adicionar(s.tipo)"
        >
          Adicionar
        </v-btn>
      </div>

      <v-card v-if="adicionando === s.tipo" variant="outlined" class="pa-4 mb-3" data-testid="novo-personagem">
        <div class="d-flex flex-wrap ga-3">
          <v-text-field
            v-model="novo_nome"
            :label="s.rotulo"
            variant="outlined"
            density="comfortable"
            :disabled="criando"
            style="min-width: 200px; flex: 2"
            data-testid="novo-personagem-nome"
            @keydown.enter="confirmar"
          />
          <v-select
            v-if="s.tipo === 'personagem'"
            v-model="novo_genero"
            :items="generos"
            item-value="valor"
            item-title="titulo"
            label="Gênero (opcional)"
            variant="outlined"
            density="comfortable"
            :disabled="criando"
            style="min-width: 160px; flex: 1"
            data-testid="novo-personagem-genero"
          />
        </div>
        <v-alert v-if="erro_criar" type="error" variant="tonal" density="compact" class="mb-3" data-testid="novo-personagem-erro">
          {{ erro_criar }}
        </v-alert>
        <div class="d-flex justify-end ga-2">
          <v-btn variant="text" :disabled="criando" data-testid="novo-personagem-cancelar" @click="cancelar">Cancelar</v-btn>
          <v-btn
            color="primary"
            :loading="criando"
            :disabled="!novo_nome.trim()"
            data-testid="novo-personagem-confirmar"
            @click="confirmar"
          >
            Confirmar
          </v-btn>
        </div>
      </v-card>

      <estado-tela v-if="fichas_do_tipo(s.tipo).length === 0" estado="vazio" :texto_vazio="s.vazio" />
      <div v-else class="d-flex flex-column ga-3">
        <card-personagem
          v-for="pers in fichas_do_tipo(s.tipo)"
          :key="pers.id"
          :personagem="pers"
          :vozes="vozes"
          :uso="uso"
          :salvar="(alteracoes) => salvar(pers.id, alteracoes)"
          @vozes-alteradas="recarregar_vozes"
        />
      </div>
    </div>
  </section>
</template>
