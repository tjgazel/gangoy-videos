// kits-e-motores · 3.4 · Tempo estimado por placa (D7).
// A média de um `nome` numa placa vem de `finalizado_em − iniciado_em` dos últimos 20 jobs
// `concluido` daquele `nome` naquela placa (jobs sem `iniciado_em` ficam de fora). Sem histórico
// na placa, vale a média das médias das outras placas para o mesmo `nome`; sem nenhum histórico,
// `null` em todas as placas — o mesmo valor, então nenhuma placa sai na frente pela estimativa.
import type { DatabaseSync } from 'node:sqlite'

const ULTIMOS = 20

// Média própria da placa (sem fallback); null sem histórico.
function media_propria(banco: DatabaseSync, nome: string, gpu: string): number | null {
  const linha = banco
    .prepare(
      `SELECT AVG(duracao) AS media, COUNT(*) AS n FROM (
         SELECT finalizado_em - iniciado_em AS duracao FROM jobs
         WHERE status = 'concluido' AND nome = ? AND gpu = ?
           AND iniciado_em IS NOT NULL AND finalizado_em IS NOT NULL
         ORDER BY finalizado_em DESC, rowid DESC
         LIMIT ${ULTIMOS}
       )`,
    )
    .get(nome, gpu) as { media: number | null; n: number }
  return Number(linha.n) > 0 && linha.media !== null ? Number(linha.media) : null
}

// Médias de cada `nome` em cada placa, já com o fallback: { placa: { nome: ms | null } }.
export function medias_por_placa(
  banco: DatabaseSync,
  nomes: readonly string[],
  placas: readonly string[],
): Record<string, Record<string, number | null>> {
  const resultado: Record<string, Record<string, number | null>> = {}
  for (const placa of placas) resultado[placa] = {}
  for (const nome of nomes) {
    const proprias = new Map(placas.map((p) => [p, media_propria(banco, nome, p)] as const))
    for (const placa of placas) {
      const propria = proprias.get(placa) ?? null
      if (propria !== null) {
        resultado[placa][nome] = propria
        continue
      }
      const outras = placas.filter((p) => p !== placa).map((p) => proprias.get(p)).filter((m): m is number => m != null)
      resultado[placa][nome] = outras.length > 0 ? outras.reduce((a, b) => a + b, 0) / outras.length : null
    }
  }
  return resultado
}

// Tempo estimado (ms) de um job `nome` na placa `gpu`; `placas` são as placas do grupo,
// usadas no fallback. null = sem nenhum histórico (igual para todas as placas).
export function tempo_estimado_ms(
  banco: DatabaseSync,
  nome: string,
  gpu: string,
  placas: readonly string[],
): number | null {
  const lista = placas.includes(gpu) ? placas : [gpu, ...placas]
  return medias_por_placa(banco, [nome], lista)[gpu][nome]
}
