<script setup lang="ts">
// Layout do projeto: carrega o projeto_atual ao mudar o :id e mostra título, resumo, abas e a aba.
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import CabecalhoPagina from '../../componentes/base/cabecalho_pagina.vue'
import EstadoTela from '../../componentes/base/estado_tela.vue'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

const route = useRoute()
const projeto_atual = useProjetoAtualStore()

const id = computed(() => String(route.params.id ?? ''))
// Enquanto o projeto do :id atual não chegou, mostra carregando ou erro (e não a etapa).
const abas = [
  { nome: 'episodios', rotulo: 'Episódios' },
  { nome: 'personagens', rotulo: 'Personagens' },
  { nome: 'plano', rotulo: 'Plano da história' },
  { nome: 'videos', rotulo: 'Vídeos finais' },
  { nome: 'configuracoes', rotulo: 'Configurações' },
]
// Resumo curto: quantidade de episódios; com documento, também o limite de minutos.
const resumo = computed(() => {
  const p = projeto_atual.projeto
  if (!p) return ''
  const n = projeto_atual.episodios.length
  const eps = `${n} ${n === 1 ? 'episódio' : 'episódios'}`
  return (p.documento_nome ? ['Documento', eps, `até ${p.max_min_episodio} min`] : [eps]).join(' · ')
})
// Na rota episodios/:n a aba Episódios continua ativa (o `to` da aba é prefixo da rota).
const pronto = computed(() => projeto_atual.projeto?.id === id.value)

watch(
  id,
  (novo) => {
    if (novo) void projeto_atual.carregar(novo)
  },
  { immediate: true },
)
</script>

<template>
  <v-container class="pb-16" fluid data-testid="layout-projeto">
    <template v-if="pronto && projeto_atual.projeto">
      <cabecalho-pagina :titulo="projeto_atual.projeto.titulo" />
      <div class="text-body-2 text-medium-emphasis mb-2" data-testid="resumo-projeto">{{ resumo }}</div>
      <v-tabs class="mb-6" color="primary">
        <v-tab
          v-for="aba in abas"
          :key="aba.nome"
          :to="`/projetos/${id}/${aba.nome}`"
          :data-testid="`aba-${aba.nome}`"
        >
          {{ aba.rotulo }}
        </v-tab>
      </v-tabs>
      <router-view />
    </template>
    <estado-tela
      v-else-if="projeto_atual.erro"
      estado="erro"
      :mensagem="projeto_atual.erro"
      @tentar="projeto_atual.carregar(id)"
    />
    <estado-tela v-else estado="carregando" />
  </v-container>
</template>
