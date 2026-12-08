<script setup lang="ts">
// Estilo (LoRA) e Checkpoint do projeto, cada um com o texto do item escolhido logo abaixo.
// O texto acompanha a escolha na hora (antes de salvar). O valor guardado é o nome do arquivo.
import { computed } from 'vue'
import type { Modelo } from '../../api'

const props = defineProps<{
  estilo: string | null
  checkpoint: string | null
  loras: string[]
  catalogo: Modelo[]
}>()
const emit = defineEmits<{
  'update:estilo': [valor: string | null]
  'update:checkpoint': [valor: string | null]
}>()

const itens_estilo = computed(() => {
  const nomes = props.estilo && !props.loras.includes(props.estilo) ? [props.estilo, ...props.loras] : props.loras
  // Estilo do catálogo aparece pelo nome ("Aquarela"); LoRA do usuário, pelo nome do arquivo.
  const nome_de = (arquivo: string) =>
    props.catalogo.find((m) => m.tipo === 'lora' && m.arquivo === arquivo)?.nome ?? arquivo
  return [{ title: 'Sem estilo', value: null as string | null }, ...nomes.map((l) => ({ title: nome_de(l), value: l as string | null }))]
})
// Só checkpoints instalados; sem nenhum, aviso com link para Sistema › Modelos.
const itens_checkpoint = computed(() =>
  props.catalogo.filter((m) => m.tipo === 'checkpoint' && m.estado === 'instalado').map((m) => ({ valor: m.arquivo, titulo: m.nome })),
)
const sem_checkpoint = computed(() => itens_checkpoint.value.length === 0)

const texto_checkpoint = computed(() => {
  if (!props.checkpoint) return ''
  return props.catalogo.find((m) => m.tipo === 'checkpoint' && m.arquivo === props.checkpoint)?.descricao ?? ''
})
const texto_estilo = computed(() => {
  if (!props.estilo) return 'Sem estilo: a imagem usa só o checkpoint.'
  const item = props.catalogo.find((m) => m.tipo === 'lora' && m.arquivo === props.estilo)
  if (!item) return 'LoRA adicionada por você, sem descrição.'
  const detalhes = `Licença: ${item.licenca ?? 'não informada'} · Palavra-gatilho: ${item.gatilho || 'nenhuma'}`
  return item.descricao ? `${item.descricao} ${detalhes}` : detalhes
})
</script>

<template>
  <div class="d-flex flex-column ga-4">
    <v-select
      :model-value="estilo"
      :items="itens_estilo"
      label="Estilo"
      variant="outlined"
      density="comfortable"
      :hint="texto_estilo"
      persistent-hint
      data-testid="select-estilo"
      @update:model-value="emit('update:estilo', $event)"
    />
    <div>
      <v-alert v-if="sem_checkpoint" type="warning" variant="tonal" density="compact" class="mb-3" data-testid="aviso-sem-checkpoint">
        Nenhum checkpoint instalado. Instale um em
        <router-link to="/sistema" data-testid="link-modelos">Sistema › Modelos</router-link>
        para gerar as imagens.
      </v-alert>
      <v-select
        :model-value="checkpoint"
        :items="itens_checkpoint"
        :disabled="sem_checkpoint"
        item-value="valor"
        item-title="titulo"
        label="Checkpoint"
        variant="outlined"
        density="comfortable"
        :hint="texto_checkpoint"
        persistent-hint
        data-testid="select-checkpoint"
        @update:model-value="emit('update:checkpoint', $event)"
      />
    </div>
  </div>
</template>
