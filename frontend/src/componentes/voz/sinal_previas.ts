// voz-provedores · 3.1 · Sinal de prévia feita: cada prévia que chamou o backend (pode ter gasto
// créditos do ElevenLabs) avisa por aqui, e o cartão de custo recarrega sem reabrir a tela.
import { ref } from 'vue'

export const versao_previas = ref(0)

export function avisar_previa_feita(): void {
  versao_previas.value++
}
