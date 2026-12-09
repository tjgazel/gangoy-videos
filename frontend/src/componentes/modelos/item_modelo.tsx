// Cartão de um modelo do catálogo (checkpoint ou LoRA): nome, tamanho, estado, "Instalar" e progresso.
// Apresentação pura: o estado efetivo e as ações chegam por props.
import type { Modelo, ModeloProgresso } from '@compartilhado/contratos'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { ChipStatus } from '@/componentes/comum/chip_status'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { BarraProgressoModelo } from './barra_progresso_modelo'
import { tamanho_legivel, type EstadoItem } from './util_modelos'

export interface ItemModeloProps {
  modelo: Modelo
  estado: EstadoItem
  progresso: ModeloProgresso | undefined
  pedindo: boolean
  mensagem_erro: string | null
  on_instalar: () => void
}

export function ItemModelo({ modelo, estado, progresso, pedindo, mensagem_erro, on_instalar }: ItemModeloProps) {
  return (
    <Card className="mb-3 p-4" data-testid={`modelo-${modelo.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base">{modelo.nome}</span>
        <span className="text-xs text-muted-foreground">{tamanho_legivel(modelo.tamanho_bytes)}</span>
        <ChipStatus status={estado} />
        <span className="grow" />
        {estado === 'ausente' && (
          <Button size="sm" variant="secondary" disabled={pedindo} data-testid="modelo-instalar" onClick={on_instalar}>
            Instalar
          </Button>
        )}
      </div>

      {modelo.descricao && <div className="mt-1 text-sm text-muted-foreground">{modelo.descricao}</div>}
      {modelo.licenca && <div className="text-xs text-muted-foreground">Licença: {modelo.licenca}</div>}
      {modelo.tipo === 'lora' && modelo.gatilho && (
        <div className="text-xs text-muted-foreground">Palavra-gatilho: {modelo.gatilho}</div>
      )}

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
