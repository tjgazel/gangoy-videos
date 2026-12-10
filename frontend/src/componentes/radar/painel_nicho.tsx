// Números do nicho (medidos, sem IA) por idioma, com a variação desde a busca anterior. Sem variação
// (primeira busca) nada é mostrado ao lado do número; sem busca concluída, o painel fica vazio.
import { IDIOMAS_RADAR, type PainelIdioma, type PainelNicho as DadosPainel, type VariacaoNicho } from '@compartilhado/contratos/radar'
import { NOME_IDIOMA } from './lista_temas'
import type { use_radar } from './use_radar'

type Campo = keyof PainelIdioma

const CAMPOS: { campo: Campo; rotulo: string; formatar: (v: number) => string }[] = [
  { campo: 'canais', rotulo: 'Canais encontrados', formatar: (v) => String(v) },
  { campo: 'novos', rotulo: 'Canais novos', formatar: (v) => String(v) },
  { campo: 'pequenos_em_alta', rotulo: 'Pequenos em alta', formatar: (v) => String(v) },
  { campo: 'mediana_views', rotulo: 'Mediana de views (30 dias)', formatar: (v) => v.toLocaleString('pt-BR') },
  { campo: 'concentracao', rotulo: 'Concentração nos 3 maiores', formatar: (v) => `${Math.round(v * 100)}%` },
  { campo: 'fatia_dark', rotulo: 'Canais dark (entre os triados)', formatar: (v) => `${Math.round(v * 100)}%` },
]

function texto_variacao(campo: Campo, v: number): string {
  const percentual = campo === 'concentracao' || campo === 'fatia_dark'
  const valor = percentual ? Math.round(v * 100) : v
  const unidade = percentual ? ' p.p.' : ''
  return `${valor > 0 ? '+' : ''}${valor.toLocaleString('pt-BR')}${unidade}`
}

interface PropsIdiomas {
  painel: DadosPainel
  variacao?: VariacaoNicho
}

// Um bloco por idioma presente no painel; reaproveitado pela comparação de temas.
export function PainelIdiomas({ painel, variacao }: PropsIdiomas) {
  const idiomas = IDIOMAS_RADAR.filter((i) => painel[i])
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {idiomas.map((idioma) => (
        <section key={idioma} aria-label={`Painel ${NOME_IDIOMA[idioma]}`} className="rounded-lg border p-3">
          <h4 className="mb-2 text-sm font-medium">{NOME_IDIOMA[idioma]}</h4>
          <dl className="grid gap-1 text-sm">
            {CAMPOS.map(({ campo, rotulo, formatar }) => {
              const valor = painel[idioma]![campo]
              const delta = variacao?.[idioma]?.[campo]
              return (
                <div key={campo} className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">{rotulo}</dt>
                  <dd className="font-medium">
                    {valor === null ? '—' : formatar(valor)}
                    {delta != null && delta !== 0 && <span data-testid={`variacao-${idioma}-${campo}`} className="ml-2 text-xs text-muted-foreground">{texto_variacao(campo, delta)}</span>}
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>
      ))}
    </div>
  )
}

export function PainelNicho({ radar }: { radar: ReturnType<typeof use_radar> }) {
  const buscas = radar.detalhe?.buscas ?? []
  const ultima = buscas[0]
  const painel = ultima?.busca.painel as DadosPainel | null | undefined
  return (
    <section aria-label="Painel do nicho" className="grid gap-2">
      <h3 className="font-medium">Painel do nicho</h3>
      {!painel ? (
        <p className="text-sm text-muted-foreground">Sem painel ainda: faça a primeira busca.</p>
      ) : (
        <>
          <PainelIdiomas painel={painel} variacao={ultima.variacao} />
          {buscas.length === 1 && <p className="text-sm text-muted-foreground">Primeira busca: ainda não há variação para mostrar.</p>}
        </>
      )}
    </section>
  )
}
