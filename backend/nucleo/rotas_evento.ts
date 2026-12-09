// F0 · T-10 · Server-Sent Events (C-9): difunde as mudanças de status dos
// jobs para os clientes conectados (barra global, painel Fila, toasts).
// executor-jobs · D-2: os assinantes vivem no barramento da instância do servidor.
import type { Express } from 'express'
import type { BarramentoEventos } from '../modulos/barramento_eventos'
import type { Relogio } from '../modulos/relogio'

// Intervalo do heartbeat `: ping` (mantém a conexão viva e detecta cliente morto).
export const INTERVALO_PING_MS = 15_000

// Registra GET /api/eventos (SSE): abre a stream, envia um frame "conexao"
// imediato (sinal de vida para o cliente), reenvia cada evento emitido e
// escreve `: ping` a cada 15 s (D-3) até a conexão fechar.
export function registrar_rotas_eventos(app: Express, barramento: BarramentoEventos, relogio: Relogio): void {
  app.get('/api/eventos', (req, res) => {
    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.flushHeaders()

    const escrever = (tipo: string, dados: unknown): void => {
      res.write(`event: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`)
    }

    const cancelar = barramento.assinar(escrever)
    escrever('conexao', { ok: true })
    const parar_ping = relogio.a_cada(INTERVALO_PING_MS, () => {
      res.write(': ping\n\n')
    })
    req.on('close', () => {
      cancelar()
      parar_ping()
    })
  })
}
