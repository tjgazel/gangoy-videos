<script setup lang="ts">
// vozes-femininas · 3.2 · v-select de voz com prévia (D5): play em cada opção e botão "Ouvir".
import { computed, ref, useAttrs, watch } from 'vue';
import { mdiPlay, mdiVolumeHigh } from '@mdi/js';
import type { FaixaEtaria, OrigemVoz, UsoVoz } from '../../api';
import { tocar_previa } from './previa_voz';
import {
  etiqueta_idioma, mesma_voz, muda_provedor, origem_da_voz, rotulo_provedor, vozes_do_seletor,
  type GeneroSeletor, type VozSeletor,
} from './ordem_vozes';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  modelValue: string | null | undefined;
  items: VozSeletor[];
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

// voz-provedores · 2.2: o banco guarda ids legados (`pf_dora`) e o catálogo devolve qualificados
// (`kokoro/pf_dora`); o v-select recebe o id do item que é a mesma voz, para mostrar o nome.
const valor_select = computed(() => {
  const v = props.modelValue;
  return props.items.find((i) => mesma_voz(i.id, v))?.id ?? v;
});
// Escolher de novo a mesma voz com o id qualificado (`kokoro/pf_dora` sobre `pf_dora`) não conta como
// troca: sem alerta nem alteração por salvar. O mesmo id exato segue como antes.
function trocar(v: string | null) {
  if (v && v !== props.modelValue && mesma_voz(v, props.modelValue)) return;
  emit('update:modelValue', v);
}

// `class` e `style` ficam no contêiner; o resto (inclusive data-testid) vai ao v-select.
const attrs = useAttrs();
const attrs_externos = computed(() => ({ class: attrs.class, style: attrs.style }));
const attrs_select = computed(() => {
  const { class: _c, style: _s, ...resto } = attrs;
  return resto;
});

function usada_por(id: string): string | null {
  const outro = props.uso?.find((u) => mesma_voz(u.voz, id) && u.dono !== props.dono?.chave);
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
// voz-provedores · 2.2: ids comparados normalizados (`pf_dora` == `kokoro/pf_dora`); a troca de provedor é avisada.
const alerta = computed((): { episodios: number[]; troca_provedor: boolean } => {
  const nenhum = { episodios: [], troca_provedor: false };
  const atual = props.dono ? props.uso?.find((u) => u.dono === props.dono?.chave) : undefined;
  const nova = props.modelValue;
  if (!atual || !nova) return nenhum;
  // Com a voz do áudio gravada (vozes_do_audio), compara com ela; sem ela (áudios antigos), usa a estabelecida.
  const do_audio = atual.vozes_do_audio ?? [];
  const base = voz_estabelecida.value?.chave === props.dono?.chave ? voz_estabelecida.value?.voz : atual.voz;
  const referencias = do_audio.length > 0 ? do_audio : base ? [base] : [];
  if (referencias.some((r) => mesma_voz(r, nova))) return nenhum;
  const episodios = atual.episodios_com_audio.filter((e) => e !== props.ignorar_episodio);
  return { episodios, troca_provedor: muda_provedor(nova, referencias) };
});
const episodios_alerta = computed(() => alerta.value.episodios);

const COR_ORIGEM: Record<OrigemVoz, string> = {
  original: 'primary', mistura: 'secondary', ajuste: 'secondary', clonada: 'info', biblioteca: 'info', design: 'info',
};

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
    :model-value="valor_select"
    :items="itens"
    :disabled="props.disabled"
    :label="props.label"
    item-value="id"
    item-title="nome"
    variant="outlined"
    density="comfortable"
    :error-messages="erro ? [erro] : []"
    @update:model-value="trocar"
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
            :color="rotulo_provedor(item.raw) === 'ElevenLabs' ? 'deep-purple' : 'teal'"
            data-testid="provedor-voz"
          >
            {{ rotulo_provedor(item.raw) }}
          </v-chip>
          <v-chip
            size="x-small"
            variant="tonal"
            class="mr-1"
            :color="COR_ORIGEM[origem_da_voz(item.raw).tipo]"
            data-testid="origem-voz"
          >
            {{ origem_da_voz(item.raw).texto }}
          </v-chip>
          <v-chip size="x-small" variant="outlined" class="mr-1" data-testid="idioma-voz">
            {{ etiqueta_idioma(item.raw) }}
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
    {{ dono?.nome }} já fala com outra voz {{ episodios_alerta.length > 1 ? 'nos episódios' : 'no episódio' }} {{ lista_pt(episodios_alerta) }}. Trocar muda a voz que o público já conhece.<template v-if="alerta.troca_provedor"> As cenas com áudio ficarão desatualizadas e precisarão ser geradas de novo.</template>
  </v-alert>
  </div>
</template>
