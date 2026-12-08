<script setup lang="ts">
// vozes-femininas · 3.2 · v-select de voz com prévia (D5): play em cada opção e botão "Ouvir".
import { computed, ref, useAttrs, watch } from 'vue';
import { mdiPlay, mdiVolumeHigh } from '@mdi/js';
import type { FaixaEtaria, UsoVoz, Voz } from '../../api';
import { tocar_previa } from './previa_voz';
import { origem_da_voz, vozes_do_seletor, type GeneroSeletor, type TipoOrigem } from './ordem_vozes';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  modelValue: string | null | undefined;
  items: Voz[];
  label?: string;
  disabled?: boolean;
  genero?: GeneroSeletor;
  // Faixa etária do personagem (null = adulto); sem a prop, não agrupa por faixa.
  faixa?: FaixaEtaria | null;
  // episodio-editavel 4.5: dono da voz, uso das vozes no projeto e episódio a desconsiderar no alerta.
  dono?: { chave: string; nome: string };
  uso?: UsoVoz[];
  ignorar_episodio?: number;
}>();
const emit = defineEmits<{ (e: 'update:modelValue', v: string | null): void }>();

// Filtro por gênero e ordem pt primeiro (D6).
const itens = computed(() => vozes_do_seletor(props.items, props.genero, props.modelValue, props.faixa));

// `class` e `style` ficam no contêiner; o resto (inclusive data-testid) vai ao v-select.
const attrs = useAttrs();
const attrs_externos = computed(() => ({ class: attrs.class, style: attrs.style }));
const attrs_select = computed(() => {
  const { class: _c, style: _s, ...resto } = attrs;
  return resto;
});

function usada_por(id: string): string | null {
  const outro = props.uso?.find((u) => u.voz === id && u.dono !== props.dono?.chave);
  return outro ? `usada por ${outro.nome}` : null;
}

function lista_pt(nums: number[]): string {
  if (nums.length <= 1) return nums.join('');
  return `${nums.slice(0, -1).join(', ')} e ${nums[nums.length - 1]}`;
}

// Alerta de continuidade (sem bloquear a troca): a voz escolhida não é a do áudio já gerado; na falta dela,
// difere da voz que o dono tinha quando o uso foi lido pela primeira vez (a estabelecida). As telas salvam na hora e recarregam o uso, então
// comparar com a voz atual do uso faria o alerta sumir logo depois da troca.
const voz_estabelecida = ref<{ chave: string; voz: string } | null>(null);
watch(
  () => [props.dono?.chave, props.uso] as const,
  ([chave]) => {
    const atual = chave ? props.uso?.find((u) => u.dono === chave) : undefined;
    if (!atual) return;
    if (voz_estabelecida.value?.chave !== chave) voz_estabelecida.value = { chave: chave as string, voz: atual.voz };
  },
  { immediate: true },
);
const episodios_alerta = computed(() => {
  const atual = props.dono ? props.uso?.find((u) => u.dono === props.dono?.chave) : undefined;
  if (!atual || !props.modelValue) return [];
  // Com a voz do áudio gravada (vozes_do_audio), compara com ela; sem ela (áudios antigos), usa a estabelecida.
  const do_audio = atual.vozes_do_audio ?? [];
  if (do_audio.length > 0) {
    if (do_audio.includes(props.modelValue)) return [];
  } else {
    const base = voz_estabelecida.value?.chave === props.dono?.chave ? voz_estabelecida.value?.voz : atual.voz;
    if (props.modelValue === base) return [];
  }
  return atual.episodios_com_audio.filter((e) => e !== props.ignorar_episodio);
});

const COR_ORIGEM: Record<TipoOrigem, string> = { original: 'primary', mistura: 'secondary', estrangeira: 'grey' };

const carregando = ref<string | null>(null);
const erro = ref('');

async function ouvir(voz: string | null | undefined) {
  if (!voz || carregando.value) return;
  erro.value = '';
  carregando.value = voz;
  try {
    await tocar_previa(voz);
  } catch (e) {
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível ouvir a prévia.';
  } finally {
    carregando.value = null;
  }
}
</script>
<template>
  <div v-bind="attrs_externos">
  <v-chip v-if="props.dono" size="small" variant="tonal" class="mb-1" data-testid="marcador-dono">
    Voz de {{ props.dono.nome }}
  </v-chip>
  <v-select
    v-bind="attrs_select"
    :model-value="props.modelValue"
    :items="itens"
    :disabled="props.disabled"
    :label="props.label"
    item-value="id"
    item-title="nome"
    variant="outlined"
    density="comfortable"
    :error-messages="erro ? [erro] : []"
    @update:model-value="(v: string | null) => emit('update:modelValue', v)"
  >
    <template #item="{ props: item_props, item }">
      <v-list-item v-bind="item_props">
        <template #append>
          <span
            v-if="usada_por(item.raw.id)"
            class="text-caption text-medium-emphasis mr-2"
            data-testid="usada-por"
          >{{ usada_por(item.raw.id) }}</span>
          <v-chip
            size="x-small"
            variant="tonal"
            class="mr-1"
            :color="COR_ORIGEM[origem_da_voz(item.raw.id).tipo]"
            data-testid="origem-voz"
          >
            {{ origem_da_voz(item.raw.id).texto }}
          </v-chip>
          <v-chip
            v-if="item.raw.faixa_etaria === 'crianca' || item.raw.faixa_etaria === 'idoso'"
            size="x-small"
            variant="tonal"
            class="mr-1"
            color="warning"
            data-testid="faixa-voz"
          >
            {{ item.raw.faixa_etaria === 'crianca' ? 'Criança' : 'Idoso' }}
          </v-chip>
          <v-btn
            icon
            size="small"
            variant="text"
            :loading="carregando === item.raw.id"
            :aria-label="`Ouvir ${item.raw.nome}`"
            data-testid="previa-opcao"
            @click.stop="ouvir(item.raw.id)"
            @mousedown.stop
          >
            <v-icon :icon="mdiPlay" />
          </v-btn>
        </template>
      </v-list-item>
    </template>
    <template #append>
      <v-btn
        variant="tonal"
        size="small"
        :prepend-icon="mdiVolumeHigh"
        :disabled="!props.modelValue || props.disabled"
        :loading="!!props.modelValue && carregando === props.modelValue"
        data-testid="ouvir-voz"
        @click="ouvir(props.modelValue)"
      >
        Ouvir
      </v-btn>
    </template>
  </v-select>
  <v-alert
    v-if="episodios_alerta.length > 0"
    type="warning"
    variant="tonal"
    density="compact"
    class="mt-1"
    data-testid="alerta-continuidade"
  >
    {{ dono?.nome }} já fala com outra voz {{ episodios_alerta.length > 1 ? 'nos episódios' : 'no episódio' }} {{ lista_pt(episodios_alerta) }}. Trocar muda a voz que o público já conhece.
  </v-alert>
  </div>
</template>
