// Passo Técnica do wizard "Nova série": modelo Ollama instalado, resolução, visual, Avançado
// (estilo/LoRA e modo de vídeo), vozes e minutos por episódio. Sem Ollama, só o seletor de modelo
// mostra o erro com a sugestão; o resto do passo segue disponível. Controlado pelo pai.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { listar_loras, listar_modelos_ollama, type ErroApi } from '@/api'
import { campos_do_modo, ITENS_MODO, valor_do_modo } from '@/lib/modo_video'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { CardsVisual } from '@/componentes/serie/cards_visual'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { Alert, AlertDescription } from '@/components/ui/alert'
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

interface Modelo { nome: string; tamanho_bytes: number | null }

export interface PassoTecnicaProps {
  valor: Tecnica
  modo_voz: ModoVoz
  on_change: (valor: Tecnica) => void
  on_modo_voz: (modo: ModoVoz) => void
  on_valido: (valido: boolean) => void
}

function formatar_tamanho(bytes: number): string {
  return `${(bytes / 1_000_000_000).toFixed(1).replace('.', ',')} GB`
}

export function PassoTecnica({ valor, modo_voz, on_change, on_modo_voz, on_valido }: PassoTecnicaProps) {
  const [carregando, set_carregando] = useState(true)
  const [erro, set_erro] = useState<string | null>(null)
  const [sugestao, set_sugestao] = useState<string | undefined>(undefined)
  const [modelos, set_modelos] = useState<Modelo[]>([])
  const [loras, set_loras] = useState<string[]>([])
  const [avancado, set_avancado] = useState(false)
  // O erro do modelo só aparece depois de o usuário sair do seletor sem escolher.
  const [modelo_tocado, set_modelo_tocado] = useState(false)

  const carregar_modelos = useCallback(async (): Promise<void> => {
    set_carregando(true)
    set_erro(null)
    set_sugestao(undefined)
    try {
      set_modelos(await listar_modelos_ollama())
    } catch (e: unknown) {
      set_modelos([])
      set_erro(e instanceof Error ? e.message : 'Não foi possível listar os modelos do Ollama.')
      set_sugestao((e as ErroApi).sugestao)
    } finally {
      set_carregando(false)
    }
  }, [])

  useEffect(() => {
    if (!RESOLUCOES.includes(valor.resolucao)) on_change({ ...valor, resolucao: '720p' })
    void carregar_modelos()
    listar_loras().then(set_loras, () => set_loras([])) // sem LoRAs, resta "Sem estilo"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const n = valor.max_min_episodio
  const minutos_valido = n == null || (Number.isInteger(n) && n >= 3 && n <= 10) // ausente: vale o padrão do backend (5)
  const valido = !erro && valor.modelo.trim().length > 0 && minutos_valido
  useEffect(() => {
    on_valido(valido)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valido])

  const opcoes_modelo = useMemo(
    () => modelos.map((m) => ({
      valor: m.nome,
      titulo: m.tamanho_bytes == null ? m.nome : `${m.nome} (${formatar_tamanho(m.tamanho_bytes)})`,
    })),
    [modelos],
  )
  const opcoes_estilo = useMemo(() => loras.map((l) => ({ valor: l, titulo: l })), [loras])
  const atualizar = (parcial: Partial<Tecnica>): void => on_change({ ...valor, ...parcial })

  // Mudar qualquer campo técnico em "Avançado" passa o visual a 'personalizado'.
  function escolher_modo(v: string | null): void {
    const campos = v ? campos_do_modo(v) : null
    if (campos) atualizar({ ...campos, visual: 'personalizado' })
  }

  return (
    <div className="grid gap-4" data-testid="passo-tecnica">
      {carregando && <EstadoTela estado="carregando" />}
      {!carregando && erro && (
        <div data-testid="modelos-erro">
          <EstadoTela estado="erro" mensagem={erro} sugestao={sugestao} on_tentar={() => void carregar_modelos()} />
        </div>
      )}
      {!carregando && !erro && modelos.length === 0 && (
        <Alert variant="aviso" data-testid="sem-modelos">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>Nenhum modelo instalado no Ollama. Instale um (por exemplo, com "ollama pull") e tente de novo.</span>
            <Button type="button" size="sm" variant="ghost" onClick={() => void carregar_modelos()}>Tentar de novo</Button>
          </AlertDescription>
        </Alert>
      )}
      {!carregando && !erro && modelos.length > 0 && (
        <div onBlur={() => set_modelo_tocado(true)}>
          <CampoSelecao
            id="campo-modelo"
            data-testid="campo-modelo"
            rotulo="Modelo Ollama *"
            valor={valor.modelo || null}
            opcoes={opcoes_modelo}
            on_change={(v) => atualizar({ modelo: v ?? '' })}
          />
          {!valor.modelo && modelo_tocado && <p className="mt-1.5 text-sm text-destructive">Escolha um modelo.</p>}
        </div>
      )}

      <CampoSelecao
        id="campo-resolucao"
        data-testid="campo-resolucao"
        rotulo="Resolução"
        valor={valor.resolucao}
        opcoes={OPCOES_RESOLUCAO}
        on_change={(v) => v && atualizar({ resolucao: v as Tecnica['resolucao'] })}
      />

      <CardsVisual valor={valor.visual} on_escolher={(visual) => atualizar({ visual })} />

      <Collapsible open={avancado} onOpenChange={set_avancado} className="rounded-md border" data-testid="painel-avancado">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" className="w-full justify-between" aria-expanded={avancado}>
            Avançado
            <ChevronDown className="size-4" aria-hidden="true" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid gap-4 p-4 pt-2">
          <CampoSelecao
            id="campo-estilo"
            data-testid="campo-estilo"
            rotulo="Estilo"
            valor={valor.estilo}
            opcoes={opcoes_estilo}
            opcao_vazia="Sem estilo"
            on_change={(v) => atualizar({ estilo: v, visual: 'personalizado' })}
          />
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
              Os pesos dos modelos de movimento são instalados na etapa Render ou em Sistema.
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
