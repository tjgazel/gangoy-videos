// Topo (48 px): migalhas montadas do `handle` das rotas (ou do canal/projeto abertos) e chip de GPU com a VRAM em uso.
import { Fragment, useEffect } from 'react'
import { Link, useMatches, type UIMatch } from 'react-router'
import { Cpu } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { DockJobs } from '@/componentes/dock_jobs'
import { useCanaisStore } from '@/stores/canais'
import { useProjetoAtualStore } from '@/stores/projeto_atual'
import { useRecursosStore } from '@/stores/recursos'
import type { MetaRota } from '@/router'
import { cn } from '@/lib/utils'

// O primeiro nvidia-smi é lento: se o perfil continuar nulo, tenta mais uma vez após este tempo.
const ESPERA_NOVA_TENTATIVA_MS = 3000

interface Migalha {
  titulo: string
  para?: string
}

const texto = (titulo: string): Migalha => ({ titulo })
const link = (titulo: string, para: string): Migalha => ({ titulo, para })

// 9,5 em vez de 9.5; inteiros sem casa decimal.
function formatar_gb(valor: number): string {
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(1).replace('.', ',')
}

function migalhas_da_rota(
  matches: UIMatch<unknown, MetaRota | undefined>[],
  projeto: { id: string; titulo: string; canal_id?: string | null; canal_nome?: string | null } | null,
  canal: { id: string; nome: string } | null,
): Migalha[] {
  const metas = matches.map((m) => m.handle).filter((h): h is MetaRota => !!h)
  // A migalha da rota mais interna vence.
  const meta = [...metas].reverse().find((h) => h.migalha !== undefined)?.migalha
  const textos = Array.isArray(meta) ? meta : meta ? [meta] : []
  const id = [...matches].reverse().find((m) => m.params.id)?.params.id

  // Rotas de projeto: "Canais › <canal> › <série> › <etapa>", com Canais e o canal como links.
  // Projeto antigo sem canal: "Projetos › <título> › <etapa>".
  if (metas.some((h) => h.projeto)) {
    const aberto = projeto?.id === id ? projeto : null
    const etapa = meta && meta !== 'Projetos' ? [texto(String(meta))] : []
    const titulo = texto(aberto?.titulo ?? 'Projeto')
    if (aberto?.canal_id && aberto.canal_nome) {
      return [link('Canais', '/canais'), link(aberto.canal_nome, `/canais/${aberto.canal_id}`), titulo, ...etapa]
    }
    return [texto('Projetos'), titulo, ...etapa]
  }
  // Wizard de série: "Canais › <nome do canal> › Nova série", com o canal carregado pelo wizard.
  if (matches.some((m) => m.id === 'nova-serie') && canal && canal.id === id) {
    return [link('Canais', '/canais'), link(canal.nome, `/canais/${canal.id}`), texto('Nova série')]
  }
  return textos.map(texto)
}

export function TopoApp() {
  const matches = useMatches() as UIMatch<unknown, MetaRota | undefined>[]
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const canal = useCanaisStore((s) => s.atual)
  const gpu = useRecursosStore((s) => s.perfil?.gpus[0])

  useEffect(() => {
    let temporizador: ReturnType<typeof setTimeout> | null = null
    let ativo = true
    void useRecursosStore
      .getState()
      .carregar()
      .then(() => {
        if (!ativo || useRecursosStore.getState().perfil) return
        temporizador = setTimeout(() => {
          temporizador = null
          void useRecursosStore.getState().carregar()
        }, ESPERA_NOVA_TENTATIVA_MS)
      })
    return () => {
      ativo = false
      if (temporizador !== null) clearTimeout(temporizador)
    }
  }, [])

  const migalhas = migalhas_da_rota(matches, projeto, canal)
  const vram = gpu ? `${formatar_gb(gpu.vram_total_gb - gpu.vram_livre_gb)}/${formatar_gb(gpu.vram_total_gb)} GB` : null

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-4 border-b bg-card px-4" data-testid="topo">
      <nav aria-label="Migalhas" className="min-w-0 shrink" data-testid="migalhas">
        <ol className="flex min-w-0 flex-nowrap items-center gap-2 text-sm">
          {migalhas.map((m, i) => (
            <Fragment key={`${i}-${m.titulo}`}>
              {i > 0 && (
                <li aria-hidden="true" className="text-muted-foreground">
                  ›
                </li>
              )}
              <li className={cn('min-w-0 truncate', !m.para && 'text-muted-foreground')} title={m.titulo}>
                {m.para ? (
                  <Link to={m.para} className="hover:underline">
                    {m.titulo}
                  </Link>
                ) : (
                  m.titulo
                )}
              </li>
            </Fragment>
          ))}
        </ol>
      </nav>
      <div className="flex min-w-0 shrink-0 items-center gap-3">
        <DockJobs />
        {/* Em janela estreita o chip mostra só a VRAM; o nome da GPU fica no title. */}
        <Badge variant={vram ? 'secondary' : 'outline'} data-testid="chip-gpu" title={gpu?.nome}>
          <Cpu />
          {gpu ? (
            <>
              <span className="hidden 2xl:inline">{gpu.nome} · </span>
              {vram}
            </>
          ) : (
            'GPU indisponível'
          )}
        </Badge>
      </div>
    </header>
  )
}
