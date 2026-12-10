// narracao-primeiro · 4.3 · D3 · Ajustes do usuário sobre a linha do tempo (funções puras).
// O corte entre duas cenas anda até ±1,5 s, encaixado no início/fim da palavra mais próxima; a narração não se move.
import {
  DESLOCAMENTO_MAX_CORTE_S,
  type AjustesLinhaDoTempo,
  type CorteAjustado,
  type ItemCena,
  type ItemLegenda,
  type LinhaDoTempo,
  type PatchLinhaDoTempo,
} from '../../compartilhado/contratos/linha_do_tempo'

// Distância mínima entre o corte e as bordas da cena, para nenhuma cena ficar vazia.
const MARGEM_S = 0.05
const arred = (n: number): number => Math.round(n * 1e6) / 1e6

// `assinaturas`: cena_id → assinatura da voz atual (a mesma gravada em cada corte).
export type AssinaturasVoz = Record<string, string>

function itens_de_cenas(linha: LinhaDoTempo): ItemCena[] {
  const t = linha.trilhas.find((x) => x.tipo === 'cenas')
  return t && t.tipo === 'cenas' ? t.itens : []
}

function legendas_de(linha: LinhaDoTempo): ItemLegenda[] {
  const t = linha.trilhas.find((x) => x.tipo === 'legenda')
  return t && t.tipo === 'legenda' ? t.itens : []
}

export function aplicar_ajustes(
  linha: LinhaDoTempo,
  ajustes: AjustesLinhaDoTempo,
  assinaturas: AssinaturasVoz,
): { linha: LinhaDoTempo; ajustes: AjustesLinhaDoTempo } {
  const copia: LinhaDoTempo = structuredClone(linha)
  const cenas = itens_de_cenas(copia)
  const legendas = legendas_de(copia)
  const mantidos: CorteAjustado[] = []
  for (const corte of ajustes.cortes) {
    const i = cenas.findIndex((c) => c.cena_id === corte.cena_a)
    const a = cenas[i]
    const b = cenas[i + 1]
    if (!a || !b || b.cena_id !== corte.cena_b) continue
    if (assinaturas[corte.cena_a] !== corte.assinatura_a || assinaturas[corte.cena_b] !== corte.assinatura_b) continue
    const original = a.fim_s
    const pedido = Math.max(-DESLOCAMENTO_MAX_CORTE_S, Math.min(DESLOCAMENTO_MAX_CORTE_S, corte.deslocamento_s))
    const minimo = Math.max(a.inicio_s + MARGEM_S, original - DESLOCAMENTO_MAX_CORTE_S)
    const maximo = Math.min(b.fim_s - MARGEM_S, original + DESLOCAMENTO_MAX_CORTE_S)
    if (minimo > maximo) continue
    const alvo = original + pedido
    let melhor = Math.max(minimo, Math.min(maximo, alvo))
    // Bordas de palavras das duas cenas dentro da faixa permitida.
    let menor_dist = Infinity
    for (const l of legendas) {
      if (l.cena_id !== corte.cena_a && l.cena_id !== corte.cena_b) continue
      for (const p of l.palavras) {
        for (const t of [p.inicio_s, p.fim_s]) {
          if (t < minimo || t > maximo) continue
          const d = Math.abs(t - alvo)
          if (d < menor_dist) { menor_dist = d; melhor = t }
        }
      }
    }
    const novo = arred(melhor)
    a.fim_s = novo
    b.inicio_s = novo
    mantidos.push({ ...corte, deslocamento_s: arred(novo - original) })
  }
  if (ajustes.estilo_legenda) copia.estilo_legenda = { ...copia.estilo_legenda, ...ajustes.estilo_legenda }
  const resultado: AjustesLinhaDoTempo = { cortes: mantidos }
  if (ajustes.estilo_legenda) resultado.estilo_legenda = ajustes.estilo_legenda
  return { linha: copia, ajustes: resultado }
}

// Junta o PATCH do cliente aos ajustes guardados: preenche as assinaturas, troca o corte do mesmo par
// e remove cortes com deslocamento 0. Lança erro pt-BR se alguma cena não existir no episódio.
export function normalizar_patch(
  atuais: AjustesLinhaDoTempo,
  patch: PatchLinhaDoTempo,
  assinaturas: AssinaturasVoz,
): AjustesLinhaDoTempo {
  let cortes = [...atuais.cortes]
  for (const p of patch.cortes ?? []) {
    for (const id of [p.cena_a, p.cena_b]) {
      if (!(id in assinaturas)) throw new Error(`A cena ${id} não existe neste episódio.`)
    }
    cortes = cortes.filter((c) => !(c.cena_a === p.cena_a && c.cena_b === p.cena_b))
    if (p.deslocamento_s !== 0) {
      cortes.push({
        cena_a: p.cena_a,
        cena_b: p.cena_b,
        assinatura_a: assinaturas[p.cena_a],
        assinatura_b: assinaturas[p.cena_b],
        deslocamento_s: p.deslocamento_s,
      })
    }
  }
  const resultado: AjustesLinhaDoTempo = { cortes }
  const estilo = patch.estilo_legenda ? { ...atuais.estilo_legenda, ...patch.estilo_legenda } : atuais.estilo_legenda
  if (estilo) resultado.estilo_legenda = estilo
  return resultado
}
