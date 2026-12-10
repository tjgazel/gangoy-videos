// Passo Técnica do wizard "Nova série": resolução, visual, Avançado (modo de vídeo), vozes e minutos
// por episódio. O modelo de IA é do sistema (tela Sistema), não da série. A imagem sai sempre do
// Z-Image Turbo; o estilo vem do texto do visual (no "personalizado", sem texto de estilo). Controlado pelo pai.
import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { campos_do_modo, ITENS_MODO, valor_do_modo } from '@/lib/modo_video'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { CardsVisual } from '@/componentes/serie/cards_visual'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import type { ModoVoz, Tecnica } from './tipos'

const RESOLUCOES = ['720p', '1080p']
const OPCOES_RESOLUCAO = RESOLUCOES.map((r) => ({ valor: r, titulo: r }))
const OPCOES_VOZ = [
  { valor: 'narrado', titulo: 'Um narrador' },
  { valor: 'personagens', titulo: 'Uma voz por personagem' },
]
const OPCOES_MODO = ITENS_MODO.map((i) => ({ valor: i.valor, titulo: i.titulo }))

export interface PassoTecnicaProps {
  valor: Tecnica
  modo_voz: ModoVoz
  on_change: (valor: Tecnica) => void
  on_modo_voz: (modo: ModoVoz) => void
  on_valido: (valido: boolean) => void
}

export function PassoTecnica({ valor, modo_voz, on_change, on_modo_voz, on_valido }: PassoTecnicaProps) {
  const [avancado, set_avancado] = useState(false)

  useEffect(() => {
    if (!RESOLUCOES.includes(valor.resolucao)) on_change({ ...valor, resolucao: '720p' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const n = valor.max_min_episodio
  const minutos_valido = n == null || (Number.isInteger(n) && n >= 3 && n <= 10) // ausente: vale o padrão do backend (5)
  const valido = minutos_valido
  useEffect(() => {
    on_valido(valido)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valido])

  const atualizar = (parcial: Partial<Tecnica>): void => on_change({ ...valor, ...parcial })

  // Mudar qualquer campo técnico em "Avançado" passa o visual a 'personalizado'.
  function escolher_modo(v: string | null): void {
    const campos = v ? campos_do_modo(v) : null
    if (campos) atualizar({ ...campos, visual: 'personalizado' })
  }

  return (
    <div className="grid gap-4" data-testid="passo-tecnica">
      <CampoSelecao
        id="campo-resolucao"
        data-testid="campo-resolucao"
        rotulo="Resolução"
        valor={valor.resolucao}
        opcoes={OPCOES_RESOLUCAO}
        on_change={(v) => v && atualizar({ resolucao: v as Tecnica['resolucao'] })}
      />

      <CardsVisual valor={valor.visual} on_escolher={(visual) => atualizar({ visual })} />
      {valor.visual === 'personalizado' && (
        <p className="text-sm text-muted-foreground" data-testid="aviso-personalizado">
          No visual personalizado, a imagem usa o Z-Image Turbo sem texto de estilo.
        </p>
      )}

      <Collapsible open={avancado} onOpenChange={set_avancado} className="rounded-md border" data-testid="painel-avancado">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" className="w-full justify-between" aria-expanded={avancado}>
            Avançado
            <ChevronDown className="size-4" aria-hidden="true" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid gap-4 p-4 pt-2">
          <div className="grid gap-1.5">
            <CampoSelecao
              id="campo-modo-video"
              data-testid="campo-modo-video"
              rotulo="Modo de vídeo"
              valor={valor_do_modo(valor.modo_video, valor.modelo_movimento)}
              opcoes={OPCOES_MODO}
              on_change={escolher_modo}
            />
            <p className="text-sm text-muted-foreground">
              Os pesos dos modelos de movimento são instalados na etapa Render ou na tela Modelos.
            </p>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <CampoSelecao
        id="campo-vozes"
        data-testid="campo-vozes"
        rotulo="Vozes"
        valor={modo_voz}
        opcoes={OPCOES_VOZ}
        on_change={(v) => v && on_modo_voz(v as ModoVoz)}
      />

      <CampoFormulario
        rotulo="Minutos por episódio"
        id="campo-max-min-episodio"
        ajuda="Alvo; cada episódio fica entre 1 min a menos e 1 min a mais"
        erro={minutos_valido ? undefined : 'Informe um número inteiro de 3 a 10.'}
      >
        <Input
          type="number"
          min={3}
          max={10}
          data-testid="campo-max-min-episodio"
          value={Number.isNaN(n) ? '' : n}
          onChange={(e) => atualizar({ max_min_episodio: Number(e.target.value) })}
        />
      </CampoFormulario>
    </div>
  )
}
