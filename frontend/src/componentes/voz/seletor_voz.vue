<script setup lang="ts">
// vozes-femininas · 3.2 · v-select de voz com prévia (D5): play em cada opção e botão "Ouvir".
// vozes-padrao · 4.4 · Só o VoxCPM2: sem chip de provedor; etiquetas "Padrão", "Design" ou "Clonada"
// e a faixa etária. O alerta de troca sempre avisa que as cenas com áudio ficarão desatualizadas.
// vozes-padrao · 4.6 · Com `excluir`, cada opção tem uma lixeira: confirma, apaga pela API e emite
// `vozes-alteradas` para o pai recarregar a lista. Voz em uso: o backend recusa e a mensagem aparece.
import { computed, ref, useAttrs, watch } from 'vue';
import { mdiDelete, mdiPlay, mdiVolumeHigh } from '@mdi/js';
import { excluir_voz_local, type UsoVoz } from '../../api';
import { tocar_previa } from './previa_voz';
import {
  etiqueta_faixa, etiqueta_voz, mesma_voz, normalizar_id_voz, vozes_do_seletor,
  type GeneroSeletor, type VozSeletor,
} from './ordem_vozes';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  modelValue: string | null | undefined;
  items: VozSeletor[];
  label?: string;
  disabled?: boolean;
  genero?: GeneroSeletor;
  // episodio-editavel 4.5: dono da voz, uso das vozes no projeto e episódio a desconsiderar no alerta.
  dono?: { chave: string; nome: string };
  uso?: UsoVoz[];
  ignorar_episodio?: number;
  excluir?: boolean;
  // voz-exclusiva-personagem · 5.3: id da voz (com ou sem `voxcpm/`) → "em uso por <nome>". Essas
  // vozes ficam desativadas, menos a voz atual do próprio dono.
  em_uso?: Record<string, string>;
}>();
const emit = defineEmits<{
  (e: 'update:modelValue', v: string | null): void;
  (e: 'vozes-alteradas'): void;
}>();

// Rótulo "em uso por <nome>" da voz, com os ids normalizados; a voz atual nunca fica bloqueada.
const em_uso_normalizado = computed(() => Object.fromEntries(
  Object.entries(props.em_uso ?? {}).map(([id, rotulo]) => [normalizar_id_voz(id), rotulo]),
));
function em_uso_de(id: string): string | null {
  if (mesma_voz(id, props.modelValue)) return null;
  return em_uso_normalizado.value[normalizar_id_voz(id)] ?? null;
}

// Filtro por gênero; vozes padrão primeiro, depois as do usuário por nome. Voz em uso: `props.disabled`
// no item, que o v-select repassa ao v-list-item e impede a escolha.
const itens = computed(() => vozes_do_seletor(props.items, props.genero, props.modelValue).map((v) =>
  em_uso_de(v.id) ? { ...v, props: { disabled: true } } : v,
));

// O id pode chegar sem o prefixo `voxcpm/`; o v-select recebe o id do item que é a mesma voz.
const valor_select = computed(() => {
  const v = props.modelValue;
  return props.items.find((i) => mesma_voz(i.id, v))?.id ?? v;
});
// Escolher de novo a mesma voz com o id qualificado não conta como troca: sem alerta nem alteração
// por salvar. O mesmo id exato segue como antes.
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
// Ids comparados normalizados (com e sem o prefixo `voxcpm/`).
const episodios_alerta = computed((): number[] => {
  const nenhum: number[] = [];
  const atual = props.dono ? props.uso?.find((u) => u.dono === props.dono?.chave) : undefined;
  const nova = props.modelValue;
  if (!atual || !nova) return nenhum;
  // Com a voz do áudio gravada (vozes_do_audio), compara com ela; sem ela (áudios antigos), usa a estabelecida.
  const do_audio = atual.vozes_do_audio ?? [];
  const base = voz_estabelecida.value?.chave === props.dono?.chave ? voz_estabelecida.value?.voz : atual.voz;
  const referencias = do_audio.length > 0 ? do_audio : base ? [base] : [];
  if (referencias.some((r) => mesma_voz(r, nova))) return nenhum;
  return atual.episodios_com_audio.filter((e) => e !== props.ignorar_episodio);
});

const COR_ETIQUETA: Record<ReturnType<typeof etiqueta_voz>, string> = { Padrão: 'primary', Design: 'secondary', Clonada: 'info' };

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

// Exclusão: a voz escolhida para apagar fica aqui até o usuário confirmar ou cancelar.
const a_excluir = ref<VozSeletor | null>(null);
const excluindo = ref(false);

async function confirmar_exclusao() {
  const voz = a_excluir.value;
  if (!voz) return;
  excluindo.value = true;
  erro.value = '';
  try {
    await excluir_voz_local(voz.id.replace(/^voxcpm\//, ''));
    emit('vozes-alteradas');
  } catch (e) {
    erro.value = e instanceof Error && e.message ? e.message : 'Não foi possível apagar a voz.';
  } finally {
    excluindo.value = false;
    a_excluir.value = null;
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
            v-if="em_uso_de(item.raw.id)"
            class="text-caption text-medium-emphasis mr-2"
            data-testid="em-uso"
          >{{ em_uso_de(item.raw.id) }}</span>
          <span
            v-else-if="usada_por(item.raw.id)"
            class="text-caption text-medium-emphasis mr-2"
            data-testid="usada-por"
          >{{ usada_por(item.raw.id) }}</span>
          <v-chip
            size="x-small"
            variant="tonal"
            class="mr-1"
            :color="COR_ETIQUETA[etiqueta_voz(item.raw)]"
            data-testid="origem-voz"
          >
            {{ etiqueta_voz(item.raw) }}
          </v-chip>
          <v-chip
            v-if="etiqueta_faixa(item.raw)"
            size="x-small"
            variant="outlined"
            class="mr-1"
            data-testid="faixa-voz"
          >
            {{ etiqueta_faixa(item.raw) }}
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
          <v-btn
            v-if="props.excluir"
            icon
            size="small"
            variant="text"
            :aria-label="`Apagar ${item.raw.nome}`"
            data-testid="excluir-voz"
            @click.stop="a_excluir = item.raw"
            @mousedown.stop
          >
            <v-icon :icon="mdiDelete" />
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
    {{ dono?.nome }} já fala com outra voz {{ episodios_alerta.length > 1 ? 'nos episódios' : 'no episódio' }} {{ lista_pt(episodios_alerta) }}. Trocar muda a voz que o público já conhece. As cenas com áudio ficarão desatualizadas e precisarão ser geradas de novo.
  </v-alert>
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
  </div>
</template>
