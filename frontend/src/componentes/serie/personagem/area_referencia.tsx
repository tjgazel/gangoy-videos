// referencias-visuais · 5.1 · Área "Referência visual" do card da ficha: sem referência ("Gerar referência"),
// geração (4 posições com o progresso de cada job), grade de candidatas (clicar seleciona, "Aprovar" confirma) e
// referência aprovada em destaque ("Gerar outras", "Remover referência", aviso de ficha mudada).
import { Loader2 } from 'lucide-react'
import { url_api_midia, type Personagem } from '@/api'
import { Button } from '@/components/ui/button'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { cn } from '@/lib/utils'
import { use_referencia_ficha, type PosicaoReferencia } from './use_referencia_ficha'

function texto_posicao(p: PosicaoReferencia): string {
  if (p.status === 'executando') return `Gerando ${Math.round(p.progresso)}%`
  if (p.status === 'erro' || p.status === 'interrompido') return 'Falhou'
  if (p.status === 'concluido') return 'Pronta'
  return 'Na fila'
}

export function AreaReferencia({ personagem }: { personagem: Personagem }) {
  const r = use_referencia_ficha(personagem)
  const ref = personagem.referencia
  const tem_candidatas = ref.candidatas.length > 0
  const ocupado = r.gerando || r.ocupado

  return (
    <section className="space-y-2" aria-label="Referência visual" data-testid="area-referencia">
      <h3 className="text-sm font-medium">Referência visual</h3>
      {ref.aprovada && ref.url && (
        <div className="flex items-start gap-3">
          <img src={url_api_midia(ref.url)} alt={`Referência de ${personagem.nome}`} className="h-40 rounded object-contain" data-testid="referencia-imagem" />
          {ref.desatualizada && (
            <p className="text-sm text-aviso" data-testid="referencia-desatualizada">A ficha mudou depois da aprovação</p>
          )}
        </div>
      )}
      {r.gerando ? (
        <div className="grid grid-cols-4 gap-2">
          {r.posicoes.map((p) => (
            <div
              key={p.indice} data-testid={`referencia-posicao-${p.indice}`}
              className="flex aspect-square items-center justify-center gap-1 rounded bg-muted text-xs text-muted-foreground"
            >
              {(p.status === 'executando' || p.status === 'pendente' || p.status === null) && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
              {texto_posicao(p)}
            </div>
          ))}
        </div>
      ) : (
        tem_candidatas && (
          <div className="grid grid-cols-4 gap-2" data-testid="referencia-candidatas">
            {ref.candidatas.map((c) => (
              <button
                key={c.indice} type="button" aria-label={`Candidata ${c.indice}`} aria-pressed={r.selecionada === c.indice}
                className={cn('overflow-hidden rounded border-2 border-transparent', r.selecionada === c.indice && 'border-primary', ref.indice === c.indice && 'ring-2 ring-success')}
                onClick={() => r.set_selecionada(c.indice)}
              >
                <img src={url_api_midia(c.url)} alt="" className="h-56 w-full bg-muted object-contain" />
              </button>
            ))}
          </div>
        )
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {tem_candidatas && !r.gerando && (
          <Button size="sm" disabled={r.selecionada === null || ocupado} onClick={() => void r.aprovar()}>Aprovar</Button>
        )}
        {ref.aprovada && (
          <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => void r.remover()}>Remover referência</Button>
        )}
        <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => void r.gerar()}>
          {ref.aprovada || tem_candidatas ? 'Gerar outras' : 'Gerar referência'}
        </Button>
      </div>
      <AlertaErro erro={r.erro} testid="referencia-erro">
        {r.sugestao && <p className="mt-1 text-sm">{r.sugestao}</p>}
      </AlertaErro>
    </section>
  )
}
