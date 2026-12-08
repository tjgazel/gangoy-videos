<script setup lang="ts">
// voz-provedores · 2.5 · Cartão de custo da voz (spec telas-projeto — 'Custo da voz visível'; design D6).
// Mostra o previsto do roteiro por provedor (ElevenLabs pago, Kokoro grátis), os créditos, a
// estimativa em reais e a cota do mês com o restante. Em 80% ou mais da cota, alerta com sugestão.
// `resumo` (opcional) mostra um custo já recebido (ex.: 422 do lote) sem buscar na API.
import { computed, onMounted, ref, watch } from 'vue'
import { custo_voz, type CustoVoz } from '../../api'
import { versao_previas } from './sinal_previas'

const props = defineProps<{ projeto_id: string; resumo?: CustoVoz | null }>()

const carregado = ref<CustoVoz | null>(null)
const erro = ref<string | null>(null)
const custo = computed(() => props.resumo ?? carregado.value)

const numero = (n: number): string => n.toLocaleString('pt-BR')
const reais = (n: number): string => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const alerta = computed(() => !!custo.value && (custo.value.cota.alerta || custo.value.cota.percentual >= 80))

async function recarregar(): Promise<void> {
  if (props.resumo) return
  erro.value = null
  try {
    carregado.value = await custo_voz(props.projeto_id)
  } catch (e: unknown) {
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível calcular o custo da voz.'
  }
}

onMounted(recarregar)
watch(() => props.projeto_id, recarregar)
// Prévia feita (teste cego, seletor): pode ter gasto créditos; recarrega para a cota refletir.
watch(versao_previas, recarregar)
defineExpose({ recarregar })
</script>

<template>
  <v-card flat class="mb-4" data-testid="custo-voz">
    <v-card-text class="text-body-2">
      <div class="text-subtitle-2 mb-2">Custo da voz</div>
      <p v-if="erro" class="text-error" data-testid="custo-voz-erro">{{ erro }}</p>
      <template v-else-if="custo">
        <div data-testid="custo-voz-pagos">
          ElevenLabs (pago): {{ numero(custo.previsto.por_provedor.eleven) }} caracteres
        </div>
        <div data-testid="custo-voz-kokoro">Kokoro (grátis): {{ numero(custo.previsto.por_provedor.kokoro) }} caracteres</div>
        <div data-testid="custo-voz-creditos">Créditos previstos: {{ numero(custo.previsto.creditos) }}</div>
        <div data-testid="custo-voz-reais">Estimativa: {{ reais(custo.previsto.reais) }}</div>
        <div v-if="custo.previas?.creditos" data-testid="custo-voz-previas">
          Prévias (teste de vozes): {{ numero(custo.previas.creditos) }} créditos
        </div>
        <div data-testid="custo-voz-cota">
          Cota do mês: {{ numero(custo.cota.usados ?? custo.realizado.creditos) }} de {{ numero(custo.cota.creditos) }} créditos usados
          ({{ custo.cota.percentual }}%)
        </div>
        <div data-testid="custo-voz-restante">Restante: {{ numero(custo.cota.restante) }} créditos</div>
        <v-alert v-if="alerta" type="warning" variant="tonal" density="compact" class="mt-2" data-testid="custo-voz-alerta">
          Você já usou {{ custo.cota.percentual }}% da cota mensal do ElevenLabs. Sugestão: use vozes Kokoro (grátis)
          ou revise o plano antes de gerar mais áudio.
        </v-alert>
      </template>
    </v-card-text>
  </v-card>
</template>
