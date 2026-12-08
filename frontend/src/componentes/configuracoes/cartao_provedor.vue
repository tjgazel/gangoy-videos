<script setup lang="ts">
// configuracao-provedores · 2.1 · Cartão genérico de provedor (spec configuracao-provedores — "Seções e
// cartões" e "Testar conexão do ElevenLabs"; design D6). Segredo é campo password sempre vazio, com o
// placeholder `••••abcd` (só o final volta da API); "Salvar" envia só o que mudou; "Remover chave"
// apaga o segredo salvo; "Testar conexão" quando o provedor é testável. Emite `atualizado`.
import { computed, ref, watch } from 'vue'
import { mdiContentSave, mdiKeyRemove, mdiLanConnect } from '@mdi/js'
import {
  remover_campo_provedor,
  salvar_provedor,
  testar_conexao_eleven,
  type CampoListadoApi,
  type CorpoSalvarProvedor,
  type ProvedorListadoApi,
} from '../../api'

const props = defineProps<{ provedor: ProvedorListadoApi }>()
const emit = defineEmits<{ atualizado: [provedor: ProvedorListadoApi] }>()

// Valor exibido de cada campo (segredo sempre começa vazio; o valor salvo nunca vem da API).
const inicial = (c: CampoListadoApi): string => (c.tipo === 'segredo' || c.valor == null ? '' : String(c.valor))
const valores = ref<Record<string, string>>({})
function reiniciar(): void {
  valores.value = Object.fromEntries(props.provedor.campos.map((c) => [c.id, inicial(c)]))
}
watch(() => props.provedor, reiniciar, { immediate: true })

const ocupado = ref(false)
const erro = ref<string | null>(null)
const resultado = ref<{ ok: boolean; texto: string } | null>(null)

const estado = computed(() => {
  const campos = props.provedor.campos
  if (campos.some((c) => c.origem === 'banco')) return { texto: 'Configurado', cor: 'success' }
  if (campos.some((c) => c.tipo === 'segredo' && c.origem === 'ambiente')) {
    return { texto: 'Usando variável de ambiente', cor: 'info' }
  }
  return { texto: 'Não configurado', cor: 'default' }
})

const placeholder = (c: CampoListadoApi): string | undefined =>
  c.tipo === 'segredo' && c.configurado && c.final ? `••••${c.final}` : undefined

// Só os campos alterados; segredo só quando digitado.
function alterados(): CorpoSalvarProvedor {
  const corpo: CorpoSalvarProvedor = {}
  for (const c of props.provedor.campos) {
    const v = (valores.value[c.id] ?? '').trim()
    if (c.tipo === 'segredo') {
      if (v) corpo[c.id] = v
    } else if (v !== inicial(c)) {
      corpo[c.id] = c.tipo === 'numero' ? (v === '' ? null : Number(v)) : v === '' ? null : v
    }
  }
  return corpo
}

const mensagem_erro = (e: unknown, padrao: string): string => (e instanceof Error && e.message ? e.message : padrao)

async function executar(acao: () => Promise<ProvedorListadoApi>, padrao: string): Promise<void> {
  ocupado.value = true
  erro.value = null
  try {
    emit('atualizado', await acao())
  } catch (e: unknown) {
    erro.value = mensagem_erro(e, padrao)
  } finally {
    ocupado.value = false
  }
}

async function salvar(): Promise<void> {
  const corpo = alterados()
  if (Object.keys(corpo).length === 0) return
  await executar(() => salvar_provedor(props.provedor.id, corpo), 'Não foi possível salvar o provedor.')
  if (!erro.value) reiniciar()
}

async function remover(campo: string): Promise<void> {
  await executar(() => remover_campo_provedor(props.provedor.id, campo), 'Não foi possível remover a chave.')
}

async function testar(): Promise<void> {
  ocupado.value = true
  erro.value = null
  resultado.value = null
  try {
    const r = await testar_conexao_eleven()
    resultado.value = { ok: r.ok, texto: r.ok && r.vozes != null ? `${r.mensagem} (${r.vozes} vozes)` : r.mensagem }
  } catch (e: unknown) {
    erro.value = mensagem_erro(e, 'Não foi possível testar a conexão.')
  } finally {
    ocupado.value = false
  }
}
</script>

<template>
  <v-card :data-testid="`provedor-${provedor.id}`" variant="outlined">
    <v-card-title class="d-flex align-center ga-2">
      <span>{{ provedor.nome }}</span>
      <v-chip :data-testid="`estado-${provedor.id}`" :color="estado.cor" size="small">{{ estado.texto }}</v-chip>
    </v-card-title>
    <v-card-text>
      <div v-if="provedor.conta" :data-testid="`conta-${provedor.id}`" class="text-body-2 mb-3">
        {{ provedor.conta }}
      </div>
      <div v-for="campo in provedor.campos" :key="campo.id" class="d-flex align-start ga-2">
        <v-text-field
          v-model="valores[campo.id]"
          :data-testid="`campo-${campo.id}`"
          :label="campo.rotulo"
          :type="campo.tipo === 'segredo' ? 'password' : campo.tipo === 'numero' ? 'number' : 'text'"
          :placeholder="placeholder(campo)"
          :persistent-placeholder="!!placeholder(campo)"
          :error-messages="campo.erro ? [campo.erro] : []"
          autocomplete="off"
          density="comfortable"
        />
        <v-btn
          v-if="campo.tipo === 'segredo' && campo.origem === 'banco'"
          :data-testid="`btn-remover-${campo.id}`"
          :prepend-icon="mdiKeyRemove"
          :disabled="ocupado"
          variant="text"
          color="error"
          class="mt-2"
          @click="remover(campo.id)"
        >
          Remover chave
        </v-btn>
      </div>
      <v-alert v-if="erro" data-testid="erro-provedor" type="error" variant="tonal" density="compact" class="mb-2">
        {{ erro }}
      </v-alert>
      <div
        v-if="resultado"
        data-testid="resultado-teste"
        :class="resultado.ok ? 'text-success' : 'text-error'"
      >{{ resultado.texto }}</div>
    </v-card-text>
    <v-card-actions>
      <v-btn
        :data-testid="`btn-salvar-${provedor.id}`"
        :prepend-icon="mdiContentSave"
        :loading="ocupado"
        color="primary"
        variant="flat"
        @click="salvar"
      >
        Salvar
      </v-btn>
      <v-btn
        v-if="provedor.testavel"
        :data-testid="`btn-testar-${provedor.id}`"
        :prepend-icon="mdiLanConnect"
        :disabled="ocupado"
        variant="text"
        @click="testar"
      >
        Testar conexão
      </v-btn>
    </v-card-actions>
  </v-card>
</template>
