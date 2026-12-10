// Card de um kit de modelos (kits-e-motores · D9): nome, descrição, tamanho, o que falta, visuais que o usam,
// barra de progresso do arquivo em download, "Instalar"/"Completar"/"Remover" (com confirmação) e a lista
// recolhida dos arquivos (reaproveita `ItemModelo`). Apresentação: estado efetivo e ações chegam por props.
import { useState } from 'react'
import type { EstadoKit, KitComEstado, ModeloProgresso } from '@compartilhado/contratos'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { ChipStatus } from '@/componentes/comum/chip_status'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { SecaoRecolhivel } from '@/componentes/comum/secao_recolhivel'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { BarraProgressoModelo } from './barra_progresso_modelo'
import { ItemModelo } from './item_modelo'
import { estado_do_item } from './util_modelos'

// Tamanho em GB com vírgula decimal: 31138512896 → "29,0 GB".
export function gb_legivel(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`
}

export interface CardKitProps {
  kit: KitComEstado
  estado: EstadoKit
  progresso_modelos: Record<string, ModeloProgresso>
  /** Quanto a remoção libera (arquivos instalados que nenhum outro kit usa). */
  bytes_liberados: number
  pedindo: boolean
  mensagem_erro: string | null
  aviso: string | null
  on_instalar: () => void
  on_remover: () => void
}

function em_download(p: ModeloProgresso | undefined): boolean {
  return p?.fase === 'baixando' || p?.fase === 'verificando'
}

export function CardKit(p: CardKitProps) {
  const { kit, estado, progresso_modelos } = p
  const [confirmando, set_confirmando] = useState(false)
  const atual = kit.arquivos.find((a) => em_download(progresso_modelos[a.id]))
  const pode_instalar = estado === 'ausente' || estado === 'parcial'
  const pode_remover = estado === 'instalado' || estado === 'parcial'

  return (
    <Card className="mb-3 p-4" data-testid={`kit-${kit.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base font-semibold">{kit.nome}</span>
        <ChipStatus status={estado} />
        <span className="grow" />
        {pode_instalar && (
          <Button size="sm" variant="secondary" disabled={p.pedindo} onClick={p.on_instalar}>
            {estado === 'parcial' ? 'Completar' : 'Instalar'} · {gb_legivel(kit.faltam_bytes)}
          </Button>
        )}
        {pode_remover && (
          <Button size="sm" variant="outline" disabled={p.pedindo} onClick={() => set_confirmando(true)}>
            Remover
          </Button>
        )}
      </div>

      <div className="mt-1 text-sm text-muted-foreground">{kit.descricao}</div>
      <div className="mt-1 text-xs text-muted-foreground">
        Tamanho total: {gb_legivel(kit.tamanho_total)}
        {estado !== 'instalado' && kit.faltam_bytes > 0 && ` · Faltam ${gb_legivel(kit.faltam_bytes)}`}
      </div>
      {kit.visuais.length > 0 && (
        <div className="text-xs text-muted-foreground">Usado pelos visuais: {kit.visuais.join(', ')}</div>
      )}

      {estado === 'baixando' && (
        <div className="mt-3" data-testid="kit-progresso">
          <div className="text-xs">{atual ? atual.nome : 'Preparando o download'}</div>
          <BarraProgressoModelo
            progresso={atual ? progresso_modelos[atual.id] : undefined}
            testid_progresso="kit-progresso-barra"
            testid_percentual="kit-percentual"
            mostrar_bytes
          />
        </div>
      )}

      {p.mensagem_erro && <AlertaErro erro={p.mensagem_erro} className="mt-3" testid="kit-erro" />}
      {p.aviso && <div className="mt-2 text-xs text-muted-foreground" data-testid="kit-aviso">{p.aviso}</div>}

      <SecaoRecolhivel
        className="mt-3"
        className_conteudo="space-y-0"
        titulo={`Arquivos (${kit.arquivos.length})`}
        testid_gatilho="kit-arquivos-gatilho"
      >
        {kit.arquivos.map((a) => (
          <ItemModelo
            key={a.id}
            modelo={a}
            estado={estado_do_item(progresso_modelos[a.id], a.estado)}
            progresso={progresso_modelos[a.id]}
            mensagem_erro={progresso_modelos[a.id]?.fase === 'erro' ? (progresso_modelos[a.id]?.erro ?? null) : null}
          />
        ))}
        {kit.nos.map((n) => (
          <div key={n.nome} className="flex items-center gap-2 text-sm">
            <span>Nó customizado: {n.nome}</span>
            <ChipStatus status={n.estado} />
          </div>
        ))}
      </SecaoRecolhivel>

      <DialogoConfirmar
        aberto={confirmando}
        titulo={`Remover o kit ${kit.nome}?`}
        descricao={`Os arquivos que nenhum outro kit usa serão apagados, liberando ${gb_legivel(p.bytes_liberados)} no disco. Os nós customizados ficam.`}
        texto_confirmar="Remover"
        destrutivo
        testid="kit-dialogo-remover"
        testid_confirmar="kit-confirmar-remover"
        on_cancelar={() => set_confirmando(false)}
        on_confirmar={() => {
          set_confirmando(false)
          p.on_remover()
        }}
      />
    </Card>
  )
}
