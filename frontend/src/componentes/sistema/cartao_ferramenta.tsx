// Cartão de uma ferramenta: ícone, rótulo, chip de estado, CUDA, ações e mensagem/progresso da instalação.
import type { ReactNode } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import type { StatusFerramenta } from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ProgressoIndeterminado } from '@/componentes/comum/progresso_indeterminado'
import { CLASSE_POR_COR } from '@/lib/cores_status'
import { icone_mdi } from '@/lib/icones'
import type { AcaoFerramenta, ProgressoFerramenta } from '@/componentes/sistema/use_ferramentas'

const ICONES: Record<string, string> = {
  ffmpeg: 'mdi-filmstrip',
  ollama: 'mdi-robot',
  python: 'mdi-language-python',
  comfyui: 'mdi-image',
  voxcpm: 'mdi-microphone',
  download: 'mdi-download',
}

const COR_ESTADO: Record<StatusFerramenta['estado'], string> = { ok: 'success', ausente: 'warning', falha: 'error' }

function rotulo_fase(fase: ProgressoFerramenta['fase']): string {
  if (fase === 'baixando') return 'Baixando…'
  if (fase === 'extraindo') return 'Extraindo…'
  return 'Instalando dependências (pip)…'
}

const mb = (b: number): string => (b / 1048576).toFixed(1).replace('.', ',')

function percentual_de(p: ProgressoFerramenta | null): number | null {
  if (!p || p.bytes === undefined || p.total === undefined || p.total <= 0) return null
  return Math.min(100, Math.floor((p.bytes / p.total) * 100))
}

function contador_de(p: ProgressoFerramenta | null): string | null {
  if (!p || p.fase !== 'baixando' || p.bytes === undefined || p.total === undefined) return null
  return `${mb(p.bytes)} MB de ${mb(p.total)} MB`
}

interface Props {
  item: StatusFerramenta
  /** "nome:acao" em execução (desabilita o botão correspondente). */
  ocupada: string | null
  em_instalacao: boolean
  progresso: ProgressoFerramenta | null
  on_agir: (nome: string, acao: AcaoFerramenta) => void
  /** Conteúdo extra do cartão (GPU, botões de voz), preenchido pela tela Sistema. */
  extra?: ReactNode
}

export function CartaoFerramenta({ item, ocupada, em_instalacao, progresso, on_agir, extra }: Props) {
  const Icone = icone_mdi(ICONES[item.nome] ?? 'mdi-cog-outline')
  const percentual = percentual_de(progresso)
  const contador = contador_de(progresso)
  return (
    <Card className="p-4" data-testid={`ferramenta-${item.nome}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
        <Icone className="size-[26px] shrink-0 text-primary" aria-hidden="true" />
        <span className="text-base">{item.rotulo}</span>
        <Badge
          variant="ghost"
          className={CLASSE_POR_COR[COR_ESTADO[item.estado]]}
          data-testid="status-ferramenta"
          data-estado={item.estado}
        >
          {item.estado}{item.versao ? ` · ${item.versao}` : ''}
        </Badge>
        {item.torch_cuda !== null && (
          <Badge
            variant="ghost"
            className={CLASSE_POR_COR[item.torch_cuda ? 'success' : 'warning']}
            data-testid="status-cuda"
          >
            CUDA: {item.torch_cuda ? 'ativo' : 'desativado'}
          </Badge>
        )}
        <div className="ml-auto flex gap-2">
          <Button
            size="sm" variant="secondary"
            disabled={ocupada === `${item.nome}:verificar`}
            data-testid="acao-verificar"
            onClick={() => on_agir(item.nome, 'verificar')}
          >
            <RefreshCw aria-hidden="true" /> Verificar
          </Button>
          {item.nome !== 'ollama' && item.estado !== 'ok' && (
            <Button
              size="sm" variant="secondary" disabled={em_instalacao}
              data-testid="acao-instalar" onClick={() => on_agir(item.nome, 'instalar')}
            >
              <Download aria-hidden="true" /> Instalar
            </Button>
          )}
          {item.estado === 'ok' && item.versao_disponivel && (
            <Button
              size="sm" disabled={em_instalacao}
              data-testid="acao-atualizar" onClick={() => on_agir(item.nome, 'atualizar')}
            >
              <Download aria-hidden="true" /> Atualizar para {item.versao_disponivel}
            </Button>
          )}
        </div>
      </div>
      <div className="mt-2 break-words pl-10 text-sm text-muted-foreground" data-testid="mensagem-status">
        {em_instalacao ? (
          <>
            <ProgressoIndeterminado
              className="mb-1"
              valor={percentual}
              data-testid="barra-progresso"
            />
            <span data-testid="rotulo-progresso">
              {progresso ? rotulo_fase(progresso.fase) : 'Instalando…'}
              {contador && ` · ${contador}`}
            </span>
          </>
        ) : (
          item.mensagem
        )}
      </div>
      {extra && <div className="mt-3 pl-10" data-testid={`extra-${item.nome}`}>{extra}</div>}
    </Card>
  )
}
