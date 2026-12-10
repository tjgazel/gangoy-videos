// resumo-fiel-documento · 4.1 · Lista de fatos do documento: nível, estimativa, marcar, mover e juntar.
// O pai salva o nível no projeto (`on_nivel`) e chama `recarregar()` pela ref.
import { useImperativeHandle, type Ref } from 'react'
import type { NivelResumo, RespostaFatos } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ProgressoIndeterminado } from '@/componentes/comum/progresso_indeterminado'
import { SugestaoErro } from '@/componentes/comum/sugestao_erro'
import { ItemFato } from './plano/item_fato'
import { SeletorNivel } from './plano/seletor_nivel'
import { use_lista_fatos } from './plano/use_lista_fatos'

export interface ListaFatosRef {
  recarregar: () => Promise<void>
}

interface Props {
  projeto_id: string
  ref?: Ref<ListaFatosRef>
  on_alterado?: (resposta: RespostaFatos) => void
  on_nivel?: (nivel: NivelResumo) => void
}

const minutos = (m: number): string => m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export function ListaFatos({ projeto_id, ref, on_alterado, on_nivel }: Props) {
  const l = use_lista_fatos(projeto_id, on_alterado)
  useImperativeHandle(ref, () => ({ recarregar: l.recarregar }), [l.recarregar])

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SeletorNivel nivel={l.nivel} on_mudar={(n) => on_nivel?.(n)} />
        {l.estimativa && (
          <span className="text-sm text-muted-foreground" data-testid="estimativa-fatos">
            {l.estimativa.fatos} fatos ≈ {l.estimativa.episodios} episódios ({minutos(l.estimativa.minutos)} min)
          </span>
        )}
      </div>

      {l.erro && (
        <Alert variant="destructive" data-testid="erro-fatos">
          <AlertDescription>
            <p>{l.erro.mensagem}</p>
            {l.erro.sugestao && <p><SugestaoErro sugestao={l.erro.sugestao} /></p>}
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={l.limpar_erro}>Fechar</Button>
          </AlertDescription>
        </Alert>
      )}

      {l.carregando && <ProgressoIndeterminado className="h-1" aria-label="Carregando fatos" />}

      {l.fatos.map((f, i) => (
        <ItemFato
          key={f.id}
          fato={f}
          indice={i}
          ocupado={l.ocupado}
          pode_subir={i > 0 && !l.fatos[i - 1].travado}
          pode_descer={i < l.fatos.length - 1 && !l.fatos[i + 1].travado}
          pode_juntar={i < l.fatos.length - 1 && !l.fatos[i + 1].travado}
          on_marcar={(v) => void l.marcar(f.id, v)}
          on_subir={() => void l.mover(i, -1)}
          on_descer={() => void l.mover(i, 1)}
          on_juntar={() => void l.juntar(i)}
        />
      ))}
    </div>
  )
}
