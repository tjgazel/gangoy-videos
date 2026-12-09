<script setup lang="ts">
// vozes-padrao · 4.11 · Modal "Gerenciar vozes" da tela Sistema (spec telas-projeto "Vozes na tela
// Sistema"): todas as vozes locais, padrão primeiro, com etiqueta, gênero e faixa; ouvir a prévia;
// renomear no próprio painel (lápis abre o campo na linha; Enter/Salvar grava, Esc/Cancelar desiste;
// nome repetido: o backend recusa e a mensagem aparece); excluir com confirmação (voz em uso: o
// backend recusa e a mensagem aparece); "Restaurar vozes padrão" quando falta alguma. Recarrega a
// lista depois de renomear, excluir ou restaurar e emite `vozes-alteradas` para o pai.
import { computed, onMounted, ref } from 'vue'
import { mdiDelete, mdiPencil, mdiPlay } from '@mdi/js'
import {
  excluir_voz_local,
  listar_vozes_locais,
  obter_vozes_padrao,
  renomear_voz_local,
  restaurar_vozes_padrao,
  type VozLocalApi,
} from '../../api'
import { tocar_previa } from './previa_voz'
import { etiqueta_faixa, etiqueta_voz, vozes_do_seletor, type VozSeletor } from './ordem_vozes'

const emit = defineEmits<{
  (e: 'fechar'): void
  (e: 'vozes-alteradas'): void
}>()

const vozes_api = ref<VozLocalApi[]>([])
const carregando_lista = ref(true)
const faltam_padrao = ref(0)
const erro = ref('')

// A voz local vira a voz do seletor (id `voxcpm/<id>`), para reusar a ordem e as etiquetas.
const vozes = computed<VozSeletor[]>(() =>
  vozes_do_seletor(
    vozes_api.value.map((v) => ({
      id: v.voz_id,
      nome: v.nome,
      genero: v.genero,
      faixa_etaria: v.faixa_etaria ?? undefined,
      origem: v.tipo === 'clonada' ? 'clonada' : 'design',
      padrao: v.padrao,
    })),
    null,
    null,
  ),
)

const COR_ETIQUETA: Record<ReturnType<typeof etiqueta_voz>, string> = { Padrão: 'primary', Design: 'secondary', Clonada: 'info' }
const TEXTO_GENERO: Record<string, string> = { feminino: 'Feminina', masculino: 'Masculina' }

function mensagem_de(e: unknown, padrao: string): string {
  return e instanceof Error && e.message ? e.message : padrao
}

async function carregar(): Promise<void> {
  try {
    vozes_api.value = await listar_vozes_locais()
  } catch (e) {
    erro.value = mensagem_de(e, 'Não foi possível carregar as vozes.')
  } finally {
    carregando_lista.value = false
  }
  // Falha ao ler o estado das vozes padrão não bloqueia: só some o "Restaurar".
  try {
    faltam_padrao.value = (await obter_vozes_padrao()).faltam
  } catch {
    faltam_padrao.value = 0
  }
}

onMounted(carregar)

const tocando = ref<string | null>(null)
async function ouvir(id: string): Promise<void> {
  if (tocando.value) return
  erro.value = ''
  tocando.value = id
  try {
    await tocar_previa(id)
  } catch (e) {
    erro.value = mensagem_de(e, 'Não foi possível ouvir a prévia.')
  } finally {
    tocando.value = null
  }
}

// Renomear: uma linha em edição por vez (abrir outra troca a anterior). Com erro, o campo fica
// aberto com o texto digitado.
const editando = ref<string | null>(null)
const nome_editado = ref('')
const salvando_nome = ref(false)
function abrir_renomear(voz: VozSeletor): void {
  editando.value = voz.id
  nome_editado.value = voz.nome
}
function cancelar_renomear(): void {
  editando.value = null
  nome_editado.value = ''
}
async function salvar_renomear(): Promise<void> {
  const id = editando.value
  if (!id || salvando_nome.value) return
  salvando_nome.value = true
  erro.value = ''
  try {
    await renomear_voz_local(id.replace(/^voxcpm\//, ''), nome_editado.value)
    cancelar_renomear()
    emit('vozes-alteradas')
    await carregar()
  } catch (e) {
    erro.value = mensagem_de(e, 'Não foi possível renomear a voz.')
  } finally {
    salvando_nome.value = false
  }
}

// Exclusão: a voz escolhida fica aqui até o usuário confirmar ou cancelar.
const a_excluir = ref<VozSeletor | null>(null)
const excluindo = ref(false)
async function confirmar_exclusao(): Promise<void> {
  const voz = a_excluir.value
  if (!voz) return
  excluindo.value = true
  erro.value = ''
  try {
    await excluir_voz_local(voz.id.replace(/^voxcpm\//, ''))
    emit('vozes-alteradas')
    await carregar()
  } catch (e) {
    erro.value = mensagem_de(e, 'Não foi possível apagar a voz.')
  } finally {
    excluindo.value = false
    a_excluir.value = null
  }
}

const restaurando = ref(false)
async function restaurar(): Promise<void> {
  restaurando.value = true
  erro.value = ''
  try {
    await restaurar_vozes_padrao()
    emit('vozes-alteradas')
    await carregar()
  } catch (e) {
    erro.value = mensagem_de(e, 'Não foi possível restaurar as vozes padrão.')
  } finally {
    restaurando.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="true" max-width="680" @update:model-value="(v: boolean) => { if (!v) emit('fechar') }">
    <v-card data-testid="modal-gerenciar-vozes">
      <v-card-title class="d-flex justify-space-between align-center">
        <span>Gerenciar vozes</span>
        <v-btn variant="text" size="small" data-testid="btn-fechar-gerenciar-vozes" @click="emit('fechar')">Fechar</v-btn>
      </v-card-title>
      <v-card-text>
        <v-alert v-if="erro" type="error" variant="tonal" density="compact" class="mb-3" data-testid="erro-gerenciar-vozes">
          {{ erro }}
        </v-alert>

        <v-progress-linear v-if="carregando_lista" indeterminate color="primary" />
        <p v-else-if="vozes.length === 0" class="text-body-2 text-medium-emphasis" data-testid="sem-vozes">
          Nenhuma voz cadastrada.
        </p>
        <v-list v-else density="compact">
          <v-list-item v-for="v in vozes" :key="v.id" data-testid="linha-voz">
            <div v-if="editando === v.id" class="d-flex align-center ga-1">
              <v-text-field
                v-model="nome_editado"
                density="compact"
                variant="outlined"
                hide-details
                autofocus
                :aria-label="`Novo nome de ${v.nome}`"
                data-testid="campo-renomear-voz"
                @keydown.enter.prevent="salvar_renomear"
                @keydown.esc.stop.prevent="cancelar_renomear"
              />
              <v-btn size="small" variant="tonal" color="primary" :loading="salvando_nome" data-testid="salvar-renomear-voz" @click="salvar_renomear">
                Salvar
              </v-btn>
              <v-btn size="small" variant="text" data-testid="cancelar-renomear-voz" @click="cancelar_renomear">Cancelar</v-btn>
            </div>
            <v-list-item-title v-else>{{ v.nome }}</v-list-item-title>
            <template #append>
              <v-chip size="x-small" variant="tonal" class="mr-1" :color="COR_ETIQUETA[etiqueta_voz(v)]" data-testid="origem-voz">
                {{ etiqueta_voz(v) }}
              </v-chip>
              <v-chip v-if="v.genero" size="x-small" variant="outlined" class="mr-1" data-testid="genero-voz">
                {{ TEXTO_GENERO[v.genero] }}
              </v-chip>
              <v-chip v-if="etiqueta_faixa(v)" size="x-small" variant="outlined" class="mr-1" data-testid="faixa-voz">
                {{ etiqueta_faixa(v) }}
              </v-chip>
              <v-btn
                icon
                size="small"
                variant="text"
                :loading="tocando === v.id"
                :aria-label="`Ouvir ${v.nome}`"
                data-testid="ouvir-voz-gerenciar"
                @click="ouvir(v.id)"
              >
                <v-icon :icon="mdiPlay" />
              </v-btn>
              <v-btn
                icon
                size="small"
                variant="text"
                :aria-label="`Renomear ${v.nome}`"
                data-testid="renomear-voz-gerenciar"
                @click="abrir_renomear(v)"
              >
                <v-icon :icon="mdiPencil" />
              </v-btn>
              <v-btn
                icon
                size="small"
                variant="text"
                :aria-label="`Apagar ${v.nome}`"
                data-testid="excluir-voz-gerenciar"
                @click="a_excluir = v"
              >
                <v-icon :icon="mdiDelete" />
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
      </v-card-text>
      <v-card-actions class="flex-wrap ga-2">
        <v-btn
          variant="tonal"
          size="small"
          :loading="restaurando"
          :disabled="faltam_padrao === 0"
          data-testid="btn-restaurar-vozes-padrao"
          @click="restaurar"
        >
          Restaurar vozes padrão
        </v-btn>
        <span v-if="faltam_padrao === 0" class="text-caption text-medium-emphasis" data-testid="padrao-completas">
          Todas as vozes padrão estão instaladas.
        </span>
        <span v-else class="text-caption text-medium-emphasis">
          {{ faltam_padrao === 1 ? 'Falta 1 voz padrão.' : `Faltam ${faltam_padrao} vozes padrão.` }}
        </span>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog :model-value="a_excluir !== null" max-width="440" @update:model-value="(v: boolean) => { if (!v) a_excluir = null }">
    <v-card data-testid="confirmar-exclusao">
      <v-card-title>Apagar a voz "{{ a_excluir?.nome }}"?</v-card-title>
      <v-card-text>
        A voz sai da lista. Se ela estiver em uso num projeto, o app avisa e não apaga.
        <template v-if="a_excluir?.padrao"> Uma voz padrão pode voltar com "Restaurar vozes padrão".</template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" data-testid="confirmar-exclusao-nao" @click="a_excluir = null">Cancelar</v-btn>
        <v-btn color="error" variant="tonal" :loading="excluindo" data-testid="confirmar-exclusao-sim" @click="confirmar_exclusao">Apagar</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
