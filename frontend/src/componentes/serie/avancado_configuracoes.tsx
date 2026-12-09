// Campos técnicos da aba Configurações (dentro de "Avançado"): modelo do Ollama, estilo, checkpoint,
// modo de vídeo e, com LTX ou Wan, o estado dos pesos. Mudar estilo, checkpoint ou modo de vídeo
// avisa a aba (`on_personalizar`), que passa o visual para "personalizado".
import type { Modelo } from '@/api'
import { campos_do_modo, ITENS_MODO, valor_do_modo } from '@/lib/modo_video'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { PacoteMovimento } from '@/componentes/modelos/pacote_movimento'
import { SelecaoImagem } from '@/componentes/episodio/selecao_imagem'

export interface ValoresAvancado {
  modelo: string
  estilo: string | null
  checkpoint: string | null
  modo_video: string
  modelo_movimento: string
  fallback: boolean
}

export interface AvancadoConfiguracoesProps {
  valores: ValoresAvancado
  itens_modelo: Array<{ valor: string; titulo: string }>
  loras: string[]
  catalogo: Modelo[]
  on_mudar: (parcial: Partial<ValoresAvancado>) => void
  on_personalizar: () => void
}

export function AvancadoConfiguracoes({ valores, itens_modelo, loras, catalogo, on_mudar, on_personalizar }: AvancadoConfiguracoesProps) {
  const modo_atual = valor_do_modo(valores.modo_video, valores.modelo_movimento)

  function escolher_modo(valor: string): void {
    const campos = campos_do_modo(valor)
    if (!campos) return
    on_mudar({
      modo_video: campos.modo_video,
      ...(campos.modelo_movimento ? { modelo_movimento: campos.modelo_movimento } : {}),
    })
    on_personalizar()
  }

  return (
    <div className="flex flex-col gap-4" data-testid="avancado-configuracoes">
      <CampoSelecao
        id="config-modelo" rotulo="Modelo do Ollama" valor={valores.modelo} opcoes={itens_modelo}
        className="flex-none" testid_campo="select-modelo" on_change={(v) => v && on_mudar({ modelo: v })}
      />

      <SelecaoImagem
        estilo={valores.estilo} checkpoint={valores.checkpoint} loras={loras} catalogo={catalogo}
        on_estilo={(v) => { on_mudar({ estilo: v }); on_personalizar() }}
        on_checkpoint={(v) => { on_mudar({ checkpoint: v }); on_personalizar() }}
      />

      <CampoSelecao
        id="config-modo-video" rotulo="Modo de vídeo" valor={modo_atual} opcoes={ITENS_MODO}
        className="flex-none" testid_campo="select-modo-video" on_change={(v) => v && escolher_modo(v)}
      />

      {modo_atual !== 'ken_burns' && (
        <div className="grid gap-3" data-testid="opcoes-movimento">
          <PacoteMovimento key={modo_atual} pacote_id={modo_atual} />
          <div className="flex items-center gap-2">
            <Switch
              id="config-fallback" checked={valores.fallback} data-testid="switch-fallback-ken-burns"
              onCheckedChange={(v) => on_mudar({ fallback: v })}
            />
            <Label htmlFor="config-fallback">Usar Ken Burns se faltar memória de vídeo</Label>
          </div>
        </div>
      )}
    </div>
  )
}
