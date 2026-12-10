// Ranking de candidatos do tema aberto: uma lista por idioma (da maior nota para a menor) e os
// filtros por estado, triagem e faixa de inscritos. Os dados e as ações vêm do `use_radar`.
import type { EstadoCandidato, FiltrosRanking, IdiomaRadar } from '@compartilhado/contratos/radar'
import { IDIOMAS_RADAR } from '@compartilhado/contratos/radar'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CartaoCandidato } from './cartao_candidato'
import { NOME_IDIOMA } from './lista_temas'
import { cn } from '@/lib/utils'
import type { use_radar } from './use_radar'

const TODOS = 'todos'
const NOME_ESTADO: Record<EstadoCandidato, string> = { novo: 'Novo', salvo: 'Salvo', descartado: 'Descartado', referencia: 'Em estudo' }
const NOME_TRIAGEM: Record<NonNullable<FiltrosRanking['triagem']>, string> = { sim: 'É dark', nao: 'Não é dark', incerto: 'Incerto', nao_avaliado: 'Não avaliado' }

function numero(texto: string): number | undefined {
  const n = Number(texto)
  return texto.trim() === '' || !Number.isInteger(n) || n < 0 ? undefined : n
}

function Filtro({ rotulo, valor, opcoes, on_mudar }: { rotulo: string; valor: string | undefined; opcoes: Record<string, string>; on_mudar: (v: string | undefined) => void }) {
  return (
    <div className="grid gap-1">
      <Label>{rotulo}</Label>
      <Select value={valor ?? TODOS} onValueChange={(v) => on_mudar(v === TODOS ? undefined : v)}>
        <SelectTrigger aria-label={rotulo} className="w-40"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todos</SelectItem>
          {Object.entries(opcoes).map(([v, nome]) => <SelectItem key={v} value={v}>{nome}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

export function RankingCandidatos({ radar }: { radar: ReturnType<typeof use_radar> }) {
  const { detalhe, filtros, triando, estudos, definir_filtros, definir_estado, avaliar, estudar } = radar
  if (!detalhe) return null
  const idiomas = IDIOMAS_RADAR.filter((i): i is IdiomaRadar => detalhe.tema.idiomas.includes(i))
  const com = (parcial: Partial<FiltrosRanking>) => {
    const novo = { ...filtros, ...parcial }
    void definir_filtros(Object.fromEntries(Object.entries(novo).filter(([, v]) => v !== undefined)) as FiltrosRanking)
  }
  return (
    <section aria-label="Ranking de candidatos" className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Filtro rotulo="Estado" valor={filtros.estado} opcoes={NOME_ESTADO} on_mudar={(v) => com({ estado: v as FiltrosRanking['estado'] })} />
        <Filtro rotulo="Triagem" valor={filtros.triagem} opcoes={NOME_TRIAGEM} on_mudar={(v) => com({ triagem: v as FiltrosRanking['triagem'] })} />
        <div className="grid gap-1">
          <Label htmlFor="inscritos-min">Inscritos mínimo</Label>
          <Input id="inscritos-min" inputMode="numeric" className="w-32" defaultValue={filtros.inscritos_min ?? ''} onBlur={(e) => com({ inscritos_min: numero(e.target.value) })} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="inscritos-max">Inscritos máximo</Label>
          <Input id="inscritos-max" inputMode="numeric" className="w-32" defaultValue={filtros.inscritos_max ?? ''} onBlur={(e) => com({ inscritos_max: numero(e.target.value) })} />
        </div>
      </div>
      {/* Dois idiomas: uma coluna por idioma. Um só: os cartões usam a largura toda, em duas colunas. */}
      <div className={cn('grid gap-6', idiomas.length > 1 && 'lg:grid-cols-2')}>
        {idiomas.map((idioma) => {
          const lista = detalhe.ranking[idioma] ?? []
          return (
            <div key={idioma} data-testid={`ranking-${idioma}`} className="grid content-start gap-2">
              <h3 className="font-medium">{NOME_IDIOMA[idioma]} <span className="text-sm text-muted-foreground">({lista.length})</span></h3>
              {lista.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum candidato.</p>
              ) : (
                <ul className={cn('grid items-start gap-3', idiomas.length === 1 && 'lg:grid-cols-2')} aria-label={`Candidatos em ${NOME_IDIOMA[idioma]}`}>
                  {lista.map((c) => (
                    <CartaoCandidato
                      key={c.id}
                      candidato={c}
                      em_triagem={triando.includes(c.canal_yt_id)}
                      em_estudo={c.id in estudos}
                      on_estado={(estado) => void definir_estado(c.id, estado)}
                      on_avaliar={() => void avaliar(c.id)}
                      on_estudar={() => void estudar(c.id)}
                    />
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
