// Cartão de edição de um episódio do plano: título, resumo e (sem documento) momentos.
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import type { EpisodioLocal } from './plano_modelo'

interface Props {
  numero: number // posição na lista (1..N)
  episodio: EpisodioLocal
  com_documento: boolean
  pode_remover: boolean
  remover_desabilitado: boolean
  on_mudar: (parcial: Partial<Pick<EpisodioLocal, 'titulo' | 'resumo' | 'momentos'>>) => void
  on_remover: () => void
}

export function CartaoEpisodio({ numero, episodio, com_documento, pode_remover, remover_desabilitado, on_mudar, on_remover }: Props) {
  return (
    <Card data-testid={`plano-episodio-${numero}`}>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Episódio {numero}</CardTitle>
        {pode_remover && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive"
            disabled={remover_desabilitado}
            data-testid={`plano-remover-${numero}`}
            onClick={on_remover}
          >
            Remover
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        <CampoFormulario rotulo="Título" id={`plano-titulo-${numero}`}>
          <Input
            data-testid={`plano-titulo-${numero}`}
            value={episodio.titulo}
            onChange={(e) => on_mudar({ titulo: e.target.value })}
          />
        </CampoFormulario>
        <CampoFormulario rotulo="Resumo" id={`plano-resumo-${numero}`}>
          <Textarea
            rows={2}
            data-testid={`plano-resumo-${numero}`}
            value={episodio.resumo}
            onChange={(e) => on_mudar({ resumo: e.target.value })}
          />
        </CampoFormulario>
        {!com_documento && (
          <CampoFormulario rotulo="Momentos (um por linha)" id={`plano-momentos-${numero}`}>
            <Textarea
              rows={3}
              data-testid={`plano-momentos-${numero}`}
              value={episodio.momentos}
              onChange={(e) => on_mudar({ momentos: e.target.value })}
            />
          </CampoFormulario>
        )}
      </CardContent>
    </Card>
  )
}
