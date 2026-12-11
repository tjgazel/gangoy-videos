// Plano da história: aviso de aprovação, edição dos episódios e botão de aprovar.
import type { Ref } from 'react'
import type { EpisodioApi, PlanoEdicao } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { PlanoRoteiro, type PlanoRoteiroRef } from '../plano_roteiro'

interface Props {
  enredo: string
  episodios: EpisodioApi[]
  com_documento: boolean
  aprovado: boolean
  salvando: boolean
  aprovando: boolean
  gerando: boolean
  plano_ref: Ref<PlanoRoteiroRef>
  on_salvar: (plano: PlanoEdicao) => void
  on_alterado: (alterado: boolean) => void
  on_aprovar: () => void
}

export function SecaoPlano(p: Props) {
  return (
    <div className="grid gap-4">
      {!p.aprovado && (
        <Alert variant="info" data-testid="aviso-aprovar-plano">
          <AlertDescription>Revise o plano e aprove para gerar o pacote do episódio 1 (título, promessa e capa).</AlertDescription>
        </Alert>
      )}
      <PlanoRoteiro
        ref={p.plano_ref}
        enredo={p.enredo}
        episodios={p.episodios}
        com_documento={p.com_documento}
        aprovado={p.aprovado}
        salvando={p.salvando}
        on_salvar={p.on_salvar}
        on_alterado={p.on_alterado}
      />
      {!p.aprovado && (
        <div className="flex justify-end">
          <Button type="button" disabled={p.gerando || p.aprovando || p.salvando} data-testid="btn-aprovar-plano" onClick={p.on_aprovar}>
            {p.aprovando ? 'Aprovando…' : 'Aprovar e gerar o pacote do episódio 1'}
          </Button>
        </div>
      )}
    </div>
  )
}
