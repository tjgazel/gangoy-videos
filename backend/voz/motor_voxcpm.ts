// vozes-gratis · 2.3 · Motor residente do VoxCPM2 (design D2). Sobe
// `ferramentas/tts/voxcpm_motor.py` uma vez por GPU e conversa por linhas JSON
// (stdin/stdout; o stderr é log). As sínteses entram numa fila, uma por vez.
// - Trocar de GPU encerra o motor e o sobe de novo com outro CUDA_VISIBLE_DEVICES.
// - Ocioso por 10 min, o motor é encerrado; `encerrar()` é para o app fechando.
// - `cancelar()` manda {"cmd":"cancelar"} e mata o processo se não houver resposta em 5 s.
// - Cada comando tem limite de 5 min. Toda falha vira ErroOperacional em pt-BR.
// O Python embutido ignora PYTHONPATH (python311._pth): a pasta de pacotes vai em
// GANGOY_VOZ_LOCAL_SITE e o script a põe no sys.path antes de importar o voxcpm.
import path from 'node:path'
import { spawn } from 'node:child_process'
import { config_padrao } from '../nucleo/config'
import { ErroOperacional } from '../nucleo/erros'
import type { FilhoProcesso, FuncaoSpawn } from './servico_tts'

export const OCIOSO_MS = 10 * 60 * 1000
export const LIMITE_CENA_MS = 5 * 60 * 1000
export const LIMITE_CANCELAR_MS = 5 * 1000

const SUGESTAO = 'Confira a voz local no painel Ferramentas e tente de novo.'
const SUGESTAO_CANCELADO = 'Gere a voz de novo quando quiser.'

// Voz desenhada: `descricao`. Voz clonada: `referencia` (+ `transcricao_referencia`, se houver).
export interface PedidoMotor {
  texto: string
  descricao?: string
  referencia?: string
  transcricao_referencia?: string
  semente: number
  saida: string
}

export interface ResultadoMotor {
  saida: string
  duracao_s: number
}

export interface Relogio {
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

export interface DepsMotor {
  spawn?: FuncaoSpawn
  relogio?: Relogio
  python?: string
  script?: string
  site?: string
  modelo?: string
}

export interface MotorVoxcpm {
  sintetizar(pedido: PedidoMotor, gpu: string, signal?: AbortSignal): Promise<ResultadoMotor>
  cancelar(): Promise<void>
  encerrar(): void
  ativo(): boolean
}

interface Resposta {
  id?: number
  ok?: boolean
  erro?: string
  saida?: string
  duracao_s?: number
  cancelado?: boolean
}

interface Pendente {
  id: number | null
  resolver(r: Resposta): void
  rejeitar(e: Error): void
  timer: unknown
}

interface Sessao {
  filho: FilhoProcesso
  gpu: string
  vivo: boolean
  pendente: Pendente | null
  buffer: string
  stderr: string
  ao_fim_cancelar?: () => void
}

const spawnar_real: FuncaoSpawn = (binario, args, ops) => spawn(binario, args, ops) as unknown as FilhoProcesso

// Lido na hora da chamada, para os timers falsos do vitest valerem.
const relogio_real: Relogio = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
}

const erro_motor = (detalhe: string): ErroOperacional => new ErroOperacional(`O motor de voz local ${detalhe}`, SUGESTAO)
const erro_cancelado = (): ErroOperacional => new ErroOperacional('A síntese no motor de voz local foi cancelada.', SUGESTAO_CANCELADO)

function ultima_linha(texto: string): string {
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  return linhas.length ? ` Último log: ${linhas[linhas.length - 1]}` : ''
}

export function criar_motor_voxcpm(deps: DepsMotor = {}): MotorVoxcpm {
  const spawnar = deps.spawn ?? spawnar_real
  const relogio = deps.relogio ?? relogio_real
  const dir = (): string => config_padrao().dir_ferramentas
  const python = (): string => deps.python ?? config_padrao().caminho_python
  const script = (): string => deps.script ?? path.join(dir(), 'tts', 'voxcpm_motor.py')
  const site = (): string => deps.site ?? path.join(dir(), 'voz_local', 'site')
  const modelo = (): string => deps.modelo ?? path.join(dir(), 'voz_local', 'modelo')

  let sessao: Sessao | null = null
  let fila: Promise<unknown> = Promise.resolve()
  let proximo_id = 1
  let timer_ocioso: unknown = null
  let cancelando: Promise<void> | null = null

  function falhar(s: Sessao, e: Error): void {
    const p = s.pendente
    if (!p) return
    s.pendente = null
    relogio.clearTimeout(p.timer)
    p.rejeitar(e)
  }

  function matar(s: Sessao): void {
    if (sessao === s) sessao = null
    if (!s.vivo) return
    s.vivo = false
    try { s.filho.kill() } catch { /* já saiu */ }
  }

  function receber(s: Sessao, linha: string): void {
    let msg: Resposta
    try { msg = JSON.parse(linha) as Resposta }
    catch { falhar(s, erro_motor('devolveu uma resposta inválida.')); matar(s); return }
    if (msg.cancelado) { s.ao_fim_cancelar?.(); return }
    const p = s.pendente
    if (!p) return
    if (p.id !== null && msg.id !== p.id) return // resposta de uma síntese já cancelada
    s.pendente = null
    relogio.clearTimeout(p.timer)
    if (msg.ok === false) p.rejeitar(erro_motor(`falhou: ${msg.erro ?? 'erro desconhecido'}.`))
    else p.resolver(msg)
  }

  function iniciar(gpu: string): Sessao {
    const env = {
      ...process.env,
      PYTHONUTF8: '1',
      PYTHONIOENCODING: 'utf-8',
      CUDA_VISIBLE_DEVICES: gpu,
      GANGOY_VOZ_LOCAL_SITE: site(),
    }
    const filho = spawnar(python(), [script()], { stdio: ['pipe', 'pipe', 'pipe'], env })
    const s: Sessao = { filho, gpu, vivo: true, pendente: null, buffer: '', stderr: '' }
    filho.stdout.on('data', (d: unknown) => {
      s.buffer += String(d)
      let i: number
      while ((i = s.buffer.indexOf('\n')) >= 0) {
        const linha = s.buffer.slice(0, i).trim()
        s.buffer = s.buffer.slice(i + 1)
        if (linha) receber(s, linha)
      }
    })
    filho.stderr.on('data', (d: unknown) => { s.stderr = (s.stderr + String(d)).slice(-4000) })
    filho.stdin.on('error', () => { /* EPIPE: o close já rejeita em pt-BR */ })
    filho.on('error', () => {
      falhar(s, erro_motor('não conseguiu iniciar. Confira se o Python embutido está instalado.'))
      matar(s)
    })
    filho.on('close', (codigo: number | null) => {
      s.vivo = false
      if (sessao === s) sessao = null
      s.ao_fim_cancelar?.()
      falhar(s, erro_motor(`encerrou de forma inesperada (código ${codigo ?? 'nenhum'}).${ultima_linha(s.stderr)}`))
    })
    return s
  }

  function enviar(s: Sessao, cmd: Record<string, unknown>, id: number | null): Promise<Resposta> {
    return new Promise((resolver, rejeitar) => {
      if (!s.vivo) { rejeitar(erro_motor('não está em execução.')); return }
      const timer = relogio.setTimeout(() => {
        falhar(s, erro_motor('passou do tempo limite de 5 minutos.'))
        matar(s)
      }, LIMITE_CENA_MS)
      s.pendente = { id, resolver, rejeitar, timer }
      s.filho.stdin.write(JSON.stringify(cmd) + '\n')
    })
  }

  function parar_ocioso(): void {
    if (timer_ocioso !== null) relogio.clearTimeout(timer_ocioso)
    timer_ocioso = null
  }

  function agendar_ocioso(): void {
    parar_ocioso()
    if (!sessao) return
    timer_ocioso = relogio.setTimeout(() => {
      timer_ocioso = null
      if (sessao) matar(sessao)
    }, OCIOSO_MS)
  }

  async function executar(pedido: PedidoMotor, gpu: string, signal?: AbortSignal): Promise<ResultadoMotor> {
    if (cancelando) await cancelando
    if (signal?.aborted) throw erro_cancelado()
    parar_ocioso()
    const ao_abortar = (): void => { void cancelar() }
    signal?.addEventListener('abort', ao_abortar, { once: true })
    try {
      if (sessao && sessao.gpu !== gpu) matar(sessao)
      if (!sessao) {
        const nova = iniciar(gpu)
        sessao = nova
        try { await enviar(nova, { cmd: 'carregar', modelo: modelo() }, null) }
        catch (e) { matar(nova); throw e }
      }
      const s = sessao
      if (!s || !s.vivo) throw erro_cancelado()
      const id = proximo_id++
      const cmd: Record<string, unknown> = { cmd: 'sintetizar', id, texto: pedido.texto, semente: pedido.semente, saida: pedido.saida }
      if (pedido.descricao) cmd.descricao = pedido.descricao
      if (pedido.referencia) cmd.referencia = pedido.referencia
      if (pedido.transcricao_referencia) cmd.transcricao_referencia = pedido.transcricao_referencia
      const r = await enviar(s, cmd, id)
      return { saida: r.saida ?? pedido.saida, duracao_s: Number(r.duracao_s) || 0 }
    } finally {
      signal?.removeEventListener('abort', ao_abortar)
      agendar_ocioso()
    }
  }

  function cancelar(): Promise<void> {
    if (cancelando) return cancelando
    const s = sessao
    if (!s || !s.vivo || !s.pendente) return Promise.resolve()
    falhar(s, erro_cancelado())
    const atual = new Promise<void>((resolve) => {
      let feito = false
      const fim = (): void => {
        if (feito) return
        feito = true
        relogio.clearTimeout(timer)
        s.ao_fim_cancelar = undefined
        if (cancelando === atual) cancelando = null
        resolve()
      }
      const timer = relogio.setTimeout(() => { matar(s); fim() }, LIMITE_CANCELAR_MS)
      s.ao_fim_cancelar = fim
      s.filho.stdin.write(JSON.stringify({ cmd: 'cancelar' }) + '\n')
    })
    cancelando = atual
    return atual
  }

  return {
    sintetizar(pedido, gpu, signal) {
      const tarefa = fila.then(() => executar(pedido, gpu, signal))
      fila = tarefa.catch(() => undefined)
      return tarefa
    },
    cancelar,
    encerrar() {
      parar_ocioso()
      const s = sessao
      if (!s) return
      falhar(s, erro_motor('foi encerrado porque o aplicativo está fechando.'))
      matar(s)
    },
    ativo: () => sessao !== null && sessao.vivo,
  }
}
