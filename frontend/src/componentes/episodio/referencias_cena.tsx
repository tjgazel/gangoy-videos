// referencias-visuais · 5.3 · Referências que a imagem da cena consulta: miniaturas com o nome da ficha e o aviso
// "Sem referência: ..." das fichas presentes sem referência aprovada (só aviso: gerar a cena continua liberado).
// Sem referências e sem fichas faltando, não mostra nada.
import { url_api_midia, type EstadoRender } from '@/api'

type CenaRender = EstadoRender['cenas'][number]

export function ReferenciasCena({ estado }: { estado?: Pick<CenaRender, 'referencias' | 'sem_referencia'> | null }) {
  const referencias = estado?.referencias ?? []
  const faltando = estado?.sem_referencia ?? []
  if (referencias.length === 0 && faltando.length === 0) return null
  return (
    <div className="space-y-1" data-testid="referencias-cena">
      {referencias.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {referencias.map((r) => (
            <li key={r.ficha_id} className="flex w-16 flex-col items-center gap-0.5 text-xs">
              <img src={url_api_midia(r.url)} alt={r.nome} className="size-16 rounded object-cover" />
              <span className="w-full truncate text-center">{r.nome}</span>
            </li>
          ))}
        </ul>
      )}
      {faltando.length > 0 && (
        <p className="text-xs text-aviso" data-testid="referencias-cena-faltando">Sem referência: {faltando.join(', ')}</p>
      )}
    </div>
  )
}
