// F0 · T-10 · Server-Sent Events (C-9, lado [T]): o cliente que assina
// GET /api/eventos recebe `job_atualizado` a cada mudança de status do job —
// a mesma sequência que o usuário percorre na [V] (criar, executar, concluir), agora pelo executor.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

let dir_app: string
let inst: InstanciaServidor | null = null
let base: string
// executor-jobs · 2.5 · As transições vêm do executor: o job 'teste' termina quando o teste manda.
const ctl = criar_manipulador_controlado()

beforeAll(async () => {
  // Banco do app em diretório temporário: o teste não pode poluir o workspace real.
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-sse-'))
  const instancia = criar_servidor({
    caminho_banco: path.join(dir_app, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: { listar_gpus: () => [], informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }), informar_ram: () => ({ total_gb: 16, livre_gb: 8 }), informar_driver: () => null },
    manipuladores: { teste: ctl.manipulador },
  })
  await instancia.iniciar()
  inst = instancia
  base = `http://127.0.0.1:${instancia.porta}`
})

afterAll(() => {
  void inst?.parar()
  try {
    rmSync(dir_app, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

interface Quadro {
  tipo: string
  dados: Record<string, unknown>
}

interface ConexaoSse {
  proximo(timeout_ms?: number): Promise<Quadro>
  fechar(): void
}

// Abre a stream /api/eventos e entrega os quadros na ordem em que chegam
// (FIFO): esperar registrado tarde ainda recebe o quadro, sem corrida.
async function abrir_sse(url_base: string): Promise<ConexaoSse> {
  const controle = new AbortController()
  const res = await fetch(`${url_base}/api/eventos`, {
    signal: controle.signal,
    headers: { Accept: 'text/event-stream' },
  })
  if (!res.ok || !res.body) {
    controle.abort()
    throw new Error(`stream /api/eventos não abriu (status ${res.status})`)
  }
  const leitor = res.body.getReader()
  const entregues: Quadro[] = []
  const fila_espera: Array<{ resolver: (q: Quadro) => void; cancelar: () => void }> = []

  const entregar = (q: Quadro): void => {
    const [espera] = fila_espera.splice(0, 1)
    if (espera) {
      espera.cancelar()
      espera.resolver(q)
      return
    }
    entregues.push(q)
  }

  void (async () => {
    const decodificador = new TextDecoder()
    let acumulado = ''
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      acumulado += decodificador.decode(value, { stream: true })
      let corte = acumulado.indexOf('\n\n')
      while (corte !== -1) {
        const bruto = acumulado.slice(0, corte)
        acumulado = acumulado.slice(corte + 2)
        const tipo =
          bruto.split('\n').find((l) => l.startsWith('event: '))?.slice('event: '.length) ?? ''
        const dados_linha = bruto.split('\n').find((l) => l.startsWith('data: '))
        if (tipo) {
          const dados = dados_linha
            ? (JSON.parse(dados_linha.slice('data: '.length)) as Record<string, unknown>)
            : {}
          entregar({ tipo, dados })
        }
        corte = acumulado.indexOf('\n\n')
      }
    }
  })().catch(() => {
    /* conexão interrompida pelo fechar(): esperado, encerra a leitura */
  })

  return {
    proximo(timeout_ms = 6000): Promise<Quadro> {
      const imediato = entregues.shift()
      if (imediato) return Promise.resolve(imediato)
      return new Promise<Quadro>((resolver, rejeitar) => {
        const timer = setTimeout(() => {
          fila_espera.splice(fila_espera.findIndex((e) => e.resolver === resolver), 1)
          rejeitar(new Error(`nenhum quadro SSE em ${String(timeout_ms)} ms`))
        }, timeout_ms)
        fila_espera.push({ resolver, cancelar: () => clearTimeout(timer) })
      })
    },
    fechar(): void {
      controle.abort()
    },
  }
}

interface JobSse {
  id: string
  status: string
}

describe('F0 T-10 — SSE da fila (C-9)', () => {
  it('cliente_sse_conecta: a stream abre e envia o frame "conexao"', async () => {
    const conexao = await abrir_sse(base)
    const quadro = await conexao.proximo()
    expect(quadro.tipo).toBe('conexao')
    expect(quadro.dados.ok).toBe(true)
    conexao.fechar()
  })

  it('evento_emite_update: job_atualizado chega a cada mudança de status', async () => {
    const conexao = await abrir_sse(base)
    await conexao.proximo() // frame "conexao"

    const criar = await fetch(`${base}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: 'teste' }),
    })
    expect(criar.status).toBe(201)
    const { job } = (await criar.json()) as { job: JobSse }
    const e1 = await conexao.proximo()
    expect(e1.tipo).toBe('job_atualizado')
    expect((e1.dados.job as JobSse).id).toBe(job.id)
    expect((e1.dados.job as JobSse).status).toBe('pendente')

    // O executor pega o job na hora: 'executando' chega sem nenhuma rota manual.
    const e2 = await conexao.proximo()
    expect((e2.dados.job as JobSse).status).toBe('executando')

    ctl.resolver(job.id)
    const e3 = await conexao.proximo()
    expect((e3.dados.job as JobSse).status).toBe('concluido')

    conexao.fechar()
  })
})
