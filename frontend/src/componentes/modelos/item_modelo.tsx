// Cartão de um arquivo de kit: nome, tamanho, estado e progresso.
// Apresentação pura: o estado efetivo chega por props (a instalação é pelo kit inteiro).
import type { ArquivoKit, ModeloProgresso } from '@compartilhado/contratos'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { ChipStatus } from '@/componentes/comum/chip_status'
import { Card } from '@/components/ui/card'
import { BarraProgressoModelo } from './barra_progresso_modelo'
import { tamanho_legivel, type EstadoItem } from './util_modelos'

export interface ItemModeloProps {
  modelo: Pick<ArquivoKit, 'id' | 'nome' | 'tamanho_bytes'>
  estado: EstadoItem
  progresso: ModeloProgresso | undefined
  mensagem_erro: string | null
}

export function ItemModelo({ modelo, estado, progresso, mensagem_erro }: ItemModeloProps) {
  return (
    <Card className="mb-3 p-4" data-testid={`modelo-${modelo.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base">{modelo.nome}</span>
        <span className="text-xs text-muted-foreground">{tamanho_legivel(modelo.tamanho_bytes)}</span>
        <ChipStatus status={estado} />
      </div>

      {estado === 'baixando' && (
        <BarraProgressoModelo
          progresso={progresso}
          testid_progresso="modelo-progresso"
          testid_percentual="modelo-percentual"
          mostrar_bytes
        />
      )}

      {mensagem_erro && (
        <AlertaErro erro={mensagem_erro} className="mt-3" testid="modelo-erro">
          {progresso?.sugestao && <p className="mt-1 text-xs">{progresso.sugestao}</p>}
        </AlertaErro>
      )}
    </Card>
  )
}
