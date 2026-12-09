// Painel de ferramentas (C-5): estado por ferramenta (ok/ausente/falha) e ações "Verificar", "Instalar" e
// "Atualizar" idempotentes. Ollama nunca é instalado pelo app. O progresso da instalação vem da fila (SSE).
import type { ReactNode } from 'react'
import type { StatusFerramenta } from '@/api'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { Alert } from '@/components/ui/alert'
import { CartaoFerramenta } from '@/componentes/sistema/cartao_ferramenta'
import { use_ferramentas } from '@/componentes/sistema/use_ferramentas'

interface Props {
  /** Conteúdo extra por ferramenta (slot `cartao-<nome>` do original). */
  render_extra?: (item: StatusFerramenta) => ReactNode
  className?: string
}

// Separa o comando entre crases da sugestão para exibi-lo em fonte mono selecionável.
function partes_da_sugestao(sugestao: string): { texto: string; comando: string } {
  const m = /`([^`]+)`/.exec(sugestao)
  if (!m) return { texto: '', comando: sugestao }
  return { texto: sugestao.replace(m[0], '').replace(/\s*:\s*$/, ':').trim(), comando: m[1] }
}

export function PainelFerramentas({ render_extra, className }: Props) {
  const f = use_ferramentas()
  const partes = partes_da_sugestao(f.gravacao?.sugestao ?? '')
  return (
    <section data-testid="tela-ferramentas" className={className}>
      <h2 className="mb-2 text-lg font-semibold">Ferramentas</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        As ações são idempotentes: instalar o que já está disponível é um no-op
        seguro. O Ollama é apenas detectado — o app nunca o instala.
      </p>

      <AlertaErro erro={f.erro_carregamento} testid="erro-carregamento" className="mb-4" />

      {f.gravacao?.estado === 'falhou' && (
        <Alert variant="aviso" className="mb-4" data-testid="alerta-gravacao">
          <div className="break-words">{f.gravacao.mensagem}</div>
          {partes.texto && <div className="mt-1 break-words">{partes.texto}</div>}
          {partes.comando && (
            <div className="mono mt-1 select-all break-words font-mono">{partes.comando}</div>
          )}
        </Alert>
      )}

      <div className="flex flex-col gap-2">
        {f.itens.map((item) => (
          <CartaoFerramenta
            key={item.nome}
            item={item}
            ocupada={f.ocupada}
            em_instalacao={f.instalando === item.nome}
            progresso={f.progresso}
            on_agir={f.agir}
            extra={render_extra?.(item)}
          />
        ))}
      </div>
    </section>
  )
}
