// Console de debug (só em desenvolvimento): mostra os últimos 50 logs registrados por `window.addDebugLog`.
import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type TipoLog = 'info' | 'error' | 'success' | 'warn'

interface Registro {
  timestamp: string
  message: string
  type: TipoLog
}

interface JanelaDebug {
  addDebugLog?: (mensagem: string, tipo?: TipoLog) => void
}

const MAXIMO_LOGS = 50

export function DebugConsole() {
  const [logs, set_logs] = useState<Registro[]>([])
  // Lido na renderização (não no módulo), para o build de produção e os testes decidirem na hora.
  const mostrar = import.meta.env.DEV

  useEffect(() => {
    const janela = globalThis as unknown as JanelaDebug
    const adicionar = (message: string, type: TipoLog = 'info') => {
      const registro: Registro = { timestamp: new Date().toLocaleTimeString(), message, type }
      set_logs((atual) => [...atual, registro].slice(-MAXIMO_LOGS))
    }
    janela.addDebugLog = adicionar
    return () => {
      if (janela.addDebugLog === adicionar) delete janela.addDebugLog
    }
  }, [])

  if (!mostrar || logs.length === 0) return null

  return (
    <section className="mx-4 mt-4 mb-2 rounded-md border bg-card text-card-foreground" data-testid="debug-console">
      <header className="flex items-center justify-between px-4 py-1 text-[0.7rem] text-muted-foreground">
        <span>DEBUG CONSOLE (SSE / Sistema)</span>
        <Button variant="ghost" size="icon-xs" aria-label="Limpar console de depuração" onClick={() => set_logs([])}>
          <Trash2 />
        </Button>
      </header>
      <div className="max-h-[200px] overflow-y-auto font-mono text-[0.7rem]">
        {logs.map((log, i) => (
          <div key={i} className={cn('border-b px-3 py-1', log.type === 'error' ? 'text-destructive' : 'text-primary')}>
            <span className="text-xs text-muted-foreground">{log.timestamp}</span>: {log.message}
          </div>
        ))}
      </div>
    </section>
  )
}
