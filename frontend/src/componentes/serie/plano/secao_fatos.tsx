// Modo resumo com documento: extrai os fatos, mostra a lista e gera os episódios a partir deles.
import type { RefObject } from 'react'
import type { NivelResumo, RespostaFatos } from '@/api'
import { Button } from '@/components/ui/button'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import type { JobFila } from '@/stores/fila'
import { ListaFatos, type ListaFatosRef } from '../lista_fatos'

interface Props {
  projeto_id: string
  job: JobFila | undefined
  extraindo: boolean
  gerando: boolean
  tem_fatos: boolean
  pode_gerar_episodios: boolean
  lista_ref: RefObject<ListaFatosRef | null>
  on_alterado: (resposta: RespostaFatos) => void
  on_nivel: (nivel: NivelResumo) => void
  on_extrair: () => void
  on_extrair_de_novo: () => void
  on_cancelar_extracao: () => void
  on_gerar_episodios: () => void
}

export function SecaoFatos(p: Props) {
  return (
    <div className="grid gap-4">
      {p.extraindo && p.job && <ProgressoJob job={p.job} on_cancelar={p.on_cancelar_extracao} />}
      {!p.tem_fatos ? (
        <div className="flex flex-wrap items-center justify-between gap-3" data-testid="sem-fatos">
          <p className="text-sm text-muted-foreground">
            Primeiro a IA lê o documento e lista os fatos, com a página de cada um. Depois você escolhe quais
            entram nos episódios.
          </p>
          <Button type="button" disabled={p.extraindo} data-testid="btn-extrair-fatos" onClick={p.on_extrair}>
            {p.extraindo ? 'Extraindo…' : 'Extrair fatos'}
          </Button>
        </div>
      ) : (
        <>
          <ListaFatos ref={p.lista_ref} projeto_id={p.projeto_id} on_alterado={p.on_alterado} on_nivel={p.on_nivel} />
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={p.extraindo || p.gerando}
              data-testid="btn-extrair-de-novo"
              onClick={p.on_extrair_de_novo}
            >
              Extrair de novo
            </Button>
            <Button type="button" disabled={!p.pode_gerar_episodios} data-testid="btn-gerar-episodios" onClick={p.on_gerar_episodios}>
              {p.gerando ? 'Gerando…' : 'Gerar episódios'}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
