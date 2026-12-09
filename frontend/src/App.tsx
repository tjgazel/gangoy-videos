// Layout raiz (elemento da rota raiz): barra lateral + área de conteúdo + avisos (sonner), seguindo o tema.
import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { SidebarInset } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { BarraLateral } from '@/componentes/barra_lateral'
import { DebugConsole } from '@/componentes/debug_console'
import { DockJobs } from '@/componentes/dock_jobs'
import { TopoApp } from '@/componentes/topo_app'
import PrimeiroUso from '@/telas/primeiro_uso'
import { useTemaStore } from '@/stores/tema'

export function App() {
  const tema = useTemaStore((s) => s.atual)
  const carregar = useTemaStore((s) => s.carregar)

  useEffect(() => {
    // API fora do ar: fica no tema padrão (escuro).
    carregar().catch((erro: unknown) => console.error('Falha ao carregar o tema:', erro))
  }, [carregar])

  return (
    <BarraLateral>
      <SidebarInset>
        <TopoApp />
        <main className="min-w-0 flex-1 overflow-auto p-4" data-testid="app-react">
          <Outlet />
        </main>
        {/* Console de debug só em desenvolvimento (o componente também confere). */}
        {import.meta.env.DEV && <DebugConsole />}
        {/* Dock de jobs (C-9): fora da rota, permanece em todas; a gaveta da fila abre dele. */}
        <DockJobs />
        {/* T-7: diálogo de primeiro uso (C-2); só abre quando o workspace não foi definido. */}
        <PrimeiroUso />
      </SidebarInset>
      <Toaster theme={tema === 'claro' ? 'light' : 'dark'} />
    </BarraLateral>
  )
}
