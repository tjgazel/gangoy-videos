// Legenda a mostrar no instante `t` (s, relativo à cena): a de `inicio <= t < fim`, ou '' se nenhuma.
export function legenda_no_tempo(legendas: Array<{ inicio: number; fim: number; texto: string }>, t: number): string {
  return legendas.find((l) => l.inicio <= t && t < l.fim)?.texto ?? ''
}
