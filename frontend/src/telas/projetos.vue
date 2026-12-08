<script setup lang="ts">
// Tela "Projetos": grade de cards com a barra de 6 etapas, busca por título e estado vazio.
// O pipeline de cada projeto é carregado depois da lista (allSettled): uma falha deixa só a
// barra daquele card neutra.
import { mdiMagnify, mdiPlus } from '@mdi/js'
import { computed, onMounted, ref } from 'vue'
import type { Etapa } from '@compartilhado/contratos'
import { listar_projetos, obter_pipeline, type Projeto } from '../api'
import CabecalhoPagina from '../componentes/base/cabecalho_pagina.vue'
import EstadoTela from '../componentes/base/estado_tela.vue'
import CardProjeto from '../componentes/projeto/card_projeto.vue'

const lista = ref<Projeto[]>([])
const etapas_por_projeto = ref<Record<string, Etapa[]>>({})
const carregando = ref(true)
const falhou = ref(false)
const busca = ref('')

// Ignora maiúsculas e acentos.
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

const filtrados = computed(() => {
  const termo = normalizar(busca.value)
  return termo ? lista.value.filter((p) => normalizar(p.titulo).includes(termo)) : lista.value
})

async function carregar_pipelines(projetos: Projeto[]): Promise<void> {
  const resultados = await Promise.allSettled(projetos.map((p) => obter_pipeline(p.id)))
  const mapa: Record<string, Etapa[]> = {}
  resultados.forEach((r, i) => {
    if (r.status === 'fulfilled') mapa[projetos[i].id] = r.value.etapas
  })
  etapas_por_projeto.value = mapa
}

async function carregar(): Promise<void> {
  carregando.value = true
  falhou.value = false
  try {
    lista.value = await listar_projetos()
  } catch {
    lista.value = []
    falhou.value = true
  } finally {
    carregando.value = false
  }
  if (lista.value.length > 0) await carregar_pipelines(lista.value)
}

onMounted(carregar)
</script>

<template>
  <v-container data-testid="tela-projetos" class="pb-16">
    <cabecalho-pagina titulo="Projetos" subtitulo="Seus vídeos animados, da ideia à montagem.">
      <template #acoes>
        <v-btn color="primary" :prepend-icon="mdiPlus" to="/projetos/novo" data-testid="btn-novo-projeto">
          Novo projeto
        </v-btn>
      </template>
    </cabecalho-pagina>

    <estado-tela v-if="carregando" estado="carregando" data-testid="projetos-carregando" />

    <estado-tela
      v-else-if="falhou"
      estado="erro"
      mensagem="Não foi possível carregar os projetos."
      sugestao="Verifique se o app terminou de iniciar e tente de novo."
      data-testid="projetos-erro"
      @tentar="carregar"
    />

    <estado-tela
      v-else-if="lista.length === 0"
      estado="vazio"
      texto_vazio="Nenhum projeto ainda. Comece pela ideia do seu primeiro vídeo animado."
      data-testid="projetos-vazio"
    >
      <template #acao_vazio>
        <v-btn color="primary" size="large" :prepend-icon="mdiPlus" to="/projetos/novo" data-testid="btn-criar-primeiro">
          Criar primeiro projeto
        </v-btn>
      </template>
    </estado-tela>

    <template v-else>
      <v-text-field
        v-model="busca"
        :prepend-inner-icon="mdiMagnify"
        label="Buscar por título"
        variant="outlined"
        density="comfortable"
        clearable
        hide-details
        class="mb-6"
        style="max-width: 420px"
        data-testid="busca-projetos"
      />
      <p v-if="filtrados.length === 0" class="text-body-1 text-medium-emphasis" data-testid="busca-sem-resultado">
        Nenhum projeto com esse título.
      </p>
      <v-row v-else data-testid="lista-projetos">
        <v-col v-for="p in filtrados" :key="p.id" cols="12" sm="6" md="4" lg="3">
          <card-projeto :projeto="p" :etapas="etapas_por_projeto[p.id]" />
        </v-col>
      </v-row>
    </template>
  </v-container>
</template>
