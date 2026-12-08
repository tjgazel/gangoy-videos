<!-- configuracao-provedores · 2.2 · Página Configurações (design D6): "Provedores de voz e IA",
     "Plataformas de publicação" (cartões de provedor) e "Pasta de trabalho" (SecaoWorkspace,
     movida da tela Sistema sem mudar o componente). -->
<template>
  <v-container data-testid="tela-configuracoes">
    <CabecalhoPagina titulo="Configurações" subtitulo="Serviços externos, plataformas de publicação e pasta de trabalho." />

    <v-alert v-if="erro" type="error" variant="tonal" class="mb-4" data-testid="erro-provedores">
      {{ erro }}
    </v-alert>

    <section class="mb-8" data-testid="secao-voz-ia">
      <h2 class="text-h6 font-weight-semibold mb-3">Provedores de voz e IA</h2>
      <CartaoProvedor
        v-for="p in voz_ia"
        :key="p.id"
        class="mb-4"
        :provedor="p"
        @atualizado="trocar"
      />
    </section>

    <section class="mb-8" data-testid="secao-publicacao">
      <h2 class="text-h6 font-weight-semibold mb-3">Plataformas de publicação</h2>
      <CartaoProvedor
        v-for="p in publicacao"
        :key="p.id"
        class="mb-4"
        :provedor="p"
        @atualizado="trocar"
      />
    </section>

    <section class="mb-8" data-testid="secao-workspace-config">
      <h2 class="text-h6 font-weight-semibold mb-3">Pasta de trabalho</h2>
      <SecaoWorkspace />
    </section>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import CabecalhoPagina from '../componentes/base/cabecalho_pagina.vue'
import CartaoProvedor from '../componentes/configuracoes/cartao_provedor.vue'
import SecaoWorkspace from '../componentes/sistema/secao_workspace.vue'
import { listar_provedores, type ProvedorListadoApi } from '../api'

const provedores = ref<ProvedorListadoApi[]>([])
const erro = ref<string | null>(null)

const voz_ia = computed(() => provedores.value.filter((p) => p.secao === 'voz_ia'))
const publicacao = computed(() => provedores.value.filter((p) => p.secao === 'publicacao'))

// O cartão devolve o provedor já salvo: troca só ele, mantendo a ordem da lista.
function trocar(novo: ProvedorListadoApi) {
  provedores.value = provedores.value.map((p) => (p.id === novo.id ? novo : p))
}

onMounted(async () => {
  try {
    provedores.value = await listar_provedores()
  } catch {
    erro.value = 'Não foi possível carregar os provedores. Abra o app pelo atalho ou reinicie-o.'
  }
})
</script>
