// pacote-publicacao · 3.3 (D6) · Bloco "Pacote do episódio" dos prompts de cenas (função pura).
// Traz o título e a promessa do pacote aprovado, com o pedido conforme a posição do bloco:
// primeiro apresenta a promessa até `promessa_s` s sem entregar a resposta; do meio não se desvia;
// último entrega o que foi prometido. Teto de 400 caracteres: o que estoura é o título/promessa.

export const TETO_BLOCO_PACOTE = 400

export interface PacoteDoBloco {
  titulo: string
  promessa: string
}

export interface PosicaoDoBloco {
  primeiro: boolean
  ultimo: boolean
}

function cortar(texto: string, max: number): string {
  const t = texto.trim()
  if (t.length <= max) return t
  return `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

export function bloco_pacote(pacote: PacoteDoBloco, posicao: PosicaoDoBloco, promessa_s: number): string {
  const pedidos: string[] = []
  if (posicao.primeiro) pedidos.push(`apresente a promessa até ${promessa_s} s, sem entregar a resposta`)
  if (posicao.ultimo) pedidos.push('entregue o que foi prometido')
  if (pedidos.length === 0) pedidos.push('não se desvie da promessa')
  const pedido = `Neste bloco: ${pedidos.join(' e ')}.`

  const cab_titulo = 'Pacote do episódio:\nTítulo: '
  const cab_promessa = '\nPromessa: '
  const fixo = cab_titulo.length + cab_promessa.length + 1 + pedido.length // 1 = quebra antes do pedido
  const livre = Math.max(0, TETO_BLOCO_PACOTE - fixo)
  const titulo = pacote.titulo.trim()
  const promessa = pacote.promessa.trim()
  // Divide o espaço livre: o título leva até 40% e a promessa fica com o resto (e a sobra do título).
  let max_titulo = Math.min(titulo.length, Math.floor(livre * 0.4))
  const max_promessa = Math.min(promessa.length, livre - max_titulo)
  max_titulo = Math.min(titulo.length, livre - max_promessa)
  return `${cab_titulo}${cortar(titulo, max_titulo)}${cab_promessa}${cortar(promessa, max_promessa)}\n${pedido}`
}
