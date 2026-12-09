<!-- Tela Sistema (design §13): "Recursos e fila" (hardware + contagens da fila) e
     "Ferramentas" (painel movido de telas/ferramentas.vue). -->
<template>
  <v-container data-testid="tela-sistema">
    <CabecalhoPagina titulo="Sistema" subtitulo="Recursos do computador, fila de trabalhos e ferramentas." />

    <EstadoTela
      v-if="recursos.falhou"
      estado="erro"
      mensagem="Não foi possível carregar os recursos do computador."
      sugestao="Abra o app pelo atalho ou reinicie-o."
      @tentar="recursos.carregar()"
    />

    <template v-else>
      <h2 class="text-h6 font-weight-semibold mb-3">Recursos e fila</h2>

      <v-card variant="outlined" class="mb-4" data-testid="cartao-recursos">
        <v-card-title class="text-subtitle-1">Computação</v-card-title>
        <v-card-text>
          <template v-if="recursos.tem_gpu">
            <v-table density="compact" data-testid="tabela-gpus">
              <thead>
                <tr>
                  <th class="text-left">GPU</th>
                  <th class="text-left">VRAM total</th>
                  <th class="text-left">VRAM livre</th>
                  <th class="text-left">LLM</th>
                  <th class="text-left">Imagem</th>
                  <th class="text-left">Movimento</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(gpu, i) in recursos.gpus" :key="gpu.nome" :data-testid="`gpu-linha-${i}`">
                  <td class="font-weight-medium">{{ gpu.nome }}</td>
                  <td>{{ gpu.vram_total_gb }} GB</td>
                  <td>{{ gpu.vram_livre_gb }} GB</td>
                  <td>
                    <v-chip size="x-small" :color="cor_tier(gpu.classes.llm)">{{ rotulo(gpu.classes.llm) }}</v-chip>
                  </td>
                  <td>
                    <v-chip size="x-small" :color="cor_tier(gpu.classes.imagem)">{{ rotulo(gpu.classes.imagem) }}</v-chip>
                  </td>
                  <td>
                    <v-chip size="x-small" :color="cor_tier(gpu.classes.movimento)">{{ rotulo(gpu.classes.movimento) }}</v-chip>
                  </td>
                </tr>
              </tbody>
            </v-table>
          </template>
          <p v-else class="mb-0 text-body-2" data-testid="sem-gpu">
            Nenhuma placa de vídeo detectada. Os recursos de processador e memória aparecem abaixo.
          </p>
          <p v-if="recursos.perfil" class="mt-3 mb-0 text-body-2" data-testid="cpu-ram">
            CPU: {{ recursos.perfil.cpu.nome }} ({{ recursos.perfil.cpu.nucleos }} núcleos) · RAM:
            {{ recursos.perfil.ram.total_gb }} GB ({{ recursos.perfil.ram.livre_gb }} GB livres)
          </p>
        </v-card-text>
      </v-card>

      <v-card variant="outlined" class="mb-8" data-testid="cartao-fila">
        <v-card-title class="text-subtitle-1">Fila de trabalhos</v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col v-for="item in contagens" :key="item.status" cols="6" sm="3" class="text-center">
              <div class="text-h5">{{ item.total }}</div>
              <ChipStatus :status="item.status" />
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>
    </template>

    <!-- vozes-padrao · 4.11: a GPU fica no cartão da ferramenta que a usa, e o cartão do VoxCPM2
         pronto cria e gerencia vozes sem abrir um projeto. -->
    <PainelFerramentas class="mb-8">
      <template #cartao-voxcpm="{ item }">
        <SeletorGpuVoz :carregar="obter_gpu_voz" :gravar="definir_gpu_voz" />
        <div v-if="item.estado === 'ok'" class="d-flex flex-wrap ga-2 mt-3">
          <v-btn size="small" variant="tonal" data-testid="btn-criar-voz-sistema" @click="criando_voz = true">
            Criar voz
          </v-btn>
          <v-btn size="small" variant="tonal" data-testid="btn-gerenciar-vozes" @click="gerenciando_vozes = true">
            Gerenciar vozes
          </v-btn>
        </div>
      </template>
      <template #cartao-comfyui>
        <SeletorGpuComfyui :carregar="obter_gpu_comfyui" :gravar="definir_gpu_comfyui" />
      </template>
    </PainelFerramentas>

    <CriarVoz v-if="criando_voz" escolher_modelo @fechar="criando_voz = false" />
    <GerenciarVozes v-if="gerenciando_vozes" @fechar="gerenciando_vozes = false" />

    <SecaoModelos />
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRecursosStore } from '../stores/recursos'
import { useFilaStore } from '../stores/fila'
import CabecalhoPagina from '../componentes/base/cabecalho_pagina.vue'
import EstadoTela from '../componentes/base/estado_tela.vue'
import ChipStatus from '../componentes/base/chip_status.vue'
import PainelFerramentas from '../componentes/sistema/painel_ferramentas.vue'
import SecaoModelos from '../componentes/secao_modelos.vue'
import SeletorGpuComfyui from '../componentes/seletor_gpu_comfyui.vue'
import SeletorGpuVoz from '../componentes/seletor_gpu_voz.vue'
import CriarVoz from '../componentes/voz/criar_voz.vue'
import GerenciarVozes from '../componentes/voz/gerenciar_vozes.vue'
import { obter_gpu_comfyui, definir_gpu_comfyui, obter_gpu_voz, definir_gpu_voz } from '../api'

const recursos = useRecursosStore()
const fila = useFilaStore()

// Modais de voz abertos pelo cartão do VoxCPM2.
const criando_voz = ref(false)
const gerenciando_vozes = ref(false)

// Contagens da fila, com o status de job que o chip_status conhece.
const contagens = computed(() => [
  { status: 'pendente', total: fila.pendentes.length },
  { status: 'executando', total: fila.ativos.length },
  { status: 'concluido', total: fila.concluidos.length },
  { status: 'erro', total: fila.com_erro.length },
])

// Rótulo em pt das classes da matriz (T-8) e cor por degrau (C-13).
const ROTULOS: Record<string, string> = {
  nao_recomendado: 'não recomendado',
  medio: 'médio',
  grande: 'grande',
  baixa: 'baixa',
  media: 'média',
  alta: 'alta',
  '720p': '720p',
  '1080p': '1080p',
  '4k': '4k',
}
function rotulo(classe: string): string {
  return ROTULOS[classe] ?? classe
}
function cor_tier(classe: string): string {
  if (['grande', 'alta', '4k'].includes(classe)) return 'success'
  if (['medio', 'media', '1080p'].includes(classe)) return 'info'
  if (['baixa', '720p'].includes(classe)) return 'warning'
  return 'error'
}

onMounted(async () => {
  await recursos.carregar()
  await fila.carregar()
  fila.conectar()
})
</script>
