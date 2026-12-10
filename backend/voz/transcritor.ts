// vozes-gratis · 3.2 · Transcritor da checagem de pronúncia (design D5).
// Abre `ferramentas/tts/transcrever.py` a cada chamada, com o faster-whisper
// `small` na CPU (int8). O script devolve só {"texto": ...} na stdout; o stderr é log.
// - O Python embutido ignora PYTHONPATH (python311._pth): a pasta de pacotes vai
//   em GANGOY_VOZ_LOCAL_SITE e o script a põe no sys.path antes do import.
// - CUDA_VISIBLE_DEVICES='' garante que o whisper não ocupe VRAM.
// Decisão: `transcrever` NUNCA lança. Transcritor não instalado vira
// {estado:'ausente'} (sem abrir processo); qualquer falha (exit ≠ 0, JSON
// inválido, erro ao abrir, timeout, abort) vira {estado:'erro', mensagem} em
// pt-BR. Assim o job (3.3) decide sozinho: ausente → "não verificada"; erro →
// também pode marcar "não verificada" sem derrubar a síntese.
// estudar-referencias · D4: `transcrever_segmentos` chama o script com
// `--segmentos` (idioma automático, aceita vídeo direto) e recebe
// {texto, idioma, segmentos:[{inicio, fim, texto}]}. Mesmas regras de nunca lançar.
import { spawn } from 'node:child_process'
import type { FilhoProcesso, FuncaoSpawn } from './servico_tts'

export const TIMEOUT_PADRAO_MS = 2 * 60 * 1000

export type ResultadoTranscricao =
  | { estado: 'ok'; texto: string }
  | { estado: 'ausente' }
  | { estado: 'erro'; mensagem: string }

export interface SegmentoFala { inicio: number; fim: number; texto: string }

export type ResultadoSegmentos =
  | { estado: 'ok'; texto: string; idioma: string; segmentos: SegmentoFala[] }
  | { estado: 'ausente' }
  | { estado: 'erro'; mensagem: string }

// narracao-primeiro · 3.1 · D2 · Palavra ouvida, com tempos em segundos.
export interface PalavraFala { inicio: number; fim: number; texto: string }

export type ResultadoPalavras =
  | { estado: 'ok'; texto: string; palavras: PalavraFala[] }
  | { estado: 'ausente' }
  | { estado: 'erro'; mensagem: string }

export interface DepsTranscritor {
  spawn?: FuncaoSpawn
  python: string
  script: string
  site: string
  modelo: string
  ffmpeg: string
  pronto: () => boolean | Promise<boolean>
  /** Limite de `transcrever`; em `transcrever_segmentos` é o piso (ver limite_segmentos_ms). */
  timeout_ms?: number
}

export interface Transcritor {
  transcrever(wav: string, signal?: AbortSignal): Promise<ResultadoTranscricao>
  transcrever_segmentos(arquivo: string, duracao_s: number, signal?: AbortSignal): Promise<ResultadoSegmentos>
  // narracao-primeiro · 3.1 · `--palavras --idioma <cod>`: {texto, palavras} com tempo por palavra.
  transcrever_palavras(wav: string, idioma: string, signal?: AbortSignal): Promise<ResultadoPalavras>
}

const ERRO_PADRAO = 'O transcritor falhou ao ler o áudio.'
const ERRO_TEMPO = 'O transcritor passou do tempo limite e foi encerrado.'
const ERRO_CANCELADO = 'A transcrição foi cancelada.'
const ERRO_JSON = 'Resposta inválida do transcritor Python.'
const ERRO_ABRIR = 'Não foi possível abrir o transcritor Python.'

const spawnar_real: FuncaoSpawn = (binario, args, ops) => spawn(binario, args, ops) as unknown as FilhoProcesso

/**
 * Tempo limite do modo com segmentos (D4): max(base, 1,5 × duração). A base é
 * o `timeout_ms` das deps quando dado (piso, útil nos testes) ou os 2 min padrão.
 * Duração inválida (NaN, negativa) fica só com a base.
 */
export function limite_segmentos_ms(duracao_s: number, base_ms: number = TIMEOUT_PADRAO_MS): number {
  const proporcional = Number.isFinite(duracao_s) && duracao_s > 0 ? Math.round(1.5 * duracao_s * 1000) : 0
  return Math.max(base_ms, proporcional)
}

type Falha = { estado: 'erro'; mensagem: string }

function validar_segmentos(corpo: unknown): ResultadoSegmentos | null {
  if (!corpo || typeof corpo !== 'object') return null
  const c = corpo as { texto?: unknown; idioma?: unknown; segmentos?: unknown }
  if (typeof c.texto !== 'string' || typeof c.idioma !== 'string' || !Array.isArray(c.segmentos)) return null
  const segmentos: SegmentoFala[] = []
  for (const s of c.segmentos as unknown[]) {
    if (!s || typeof s !== 'object') return null
    const { inicio, fim, texto } = s as { inicio?: unknown; fim?: unknown; texto?: unknown }
    if (typeof inicio !== 'number' || typeof fim !== 'number' || typeof texto !== 'string') return null
    if (!Number.isFinite(inicio) || !Number.isFinite(fim) || fim < inicio) return null
    segmentos.push({ inicio, fim, texto })
  }
  return { estado: 'ok', texto: c.texto, idioma: c.idioma, segmentos }
}

// Palavras com tempos finitos, fim ≥ início e início não decrescente; senão null (vira erro).
function validar_palavras(corpo: unknown): ResultadoPalavras | null {
  if (!corpo || typeof corpo !== 'object') return null
  const c = corpo as { texto?: unknown; palavras?: unknown }
  if (typeof c.texto !== 'string' || !Array.isArray(c.palavras)) return null
  const palavras: PalavraFala[] = []
  let anterior = 0
  for (const p of c.palavras as unknown[]) {
    if (!p || typeof p !== 'object') return null
    const { inicio, fim, texto } = p as { inicio?: unknown; fim?: unknown; texto?: unknown }
    if (typeof inicio !== 'number' || typeof fim !== 'number' || typeof texto !== 'string') return null
    if (!Number.isFinite(inicio) || !Number.isFinite(fim) || inicio < 0 || fim < inicio || inicio < anterior) return null
    anterior = inicio
    palavras.push({ inicio, fim, texto })
  }
  return { estado: 'ok', texto: c.texto, palavras }
}

export function criar_transcritor(deps: DepsTranscritor): Transcritor {
  const spawnar = deps.spawn ?? spawnar_real
  const limite = deps.timeout_ms ?? TIMEOUT_PADRAO_MS

  // Abre o script, aplica tempo limite e abort, e entrega a stdout ao `ler`
  // (que devolve null quando o JSON não tem o formato esperado).
  async function executar<R extends { estado: string }>(
    args: string[], limite_ms: number, ler: (corpo: unknown) => R | null, signal?: AbortSignal,
  ): Promise<R | Falha | { estado: 'ausente' }> {
    let pronto = false
    try { pronto = await deps.pronto() } catch { pronto = false }
    if (!pronto) return { estado: 'ausente' }
    if (signal?.aborted) return { estado: 'erro', mensagem: ERRO_CANCELADO }

    return new Promise((resolve) => {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        GANGOY_VOZ_LOCAL_SITE: deps.site,
        CUDA_VISIBLE_DEVICES: '',
      }
      let filho: FilhoProcesso
      try {
        filho = spawnar(deps.python, args, { stdio: ['pipe', 'pipe', 'pipe'], env })
      } catch {
        resolve({ estado: 'erro', mensagem: ERRO_ABRIR })
        return
      }
      let saida = ''
      let falha = ''
      let encerrado = false
      const terminar = (r: R | Falha): void => {
        if (encerrado) return
        encerrado = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', ao_abortar)
        resolve(r)
      }
      // Timeout e abort matam o processo e resolvem na hora (não esperam o close).
      const ao_abortar = (): void => { filho.kill(); terminar({ estado: 'erro', mensagem: ERRO_CANCELADO }) }
      const timer = setTimeout(() => { filho.kill(); terminar({ estado: 'erro', mensagem: ERRO_TEMPO }) }, limite_ms)
      signal?.addEventListener('abort', ao_abortar, { once: true })

      filho.stdout.on('data', (d: unknown) => { saida += String(d) })
      filho.stderr.on('data', (d: unknown) => { falha += String(d) })
      filho.stdin.on('error', () => { /* EPIPE ignorado: o close resolve */ })
      filho.on('error', () => terminar({ estado: 'erro', mensagem: ERRO_ABRIR }))
      filho.on('close', (codigo: number | null) => {
        if (codigo !== 0) {
          const detalhe = falha.trim().split(/\r?\n/).slice(-3).join(' ').trim()
          terminar({ estado: 'erro', mensagem: detalhe ? `${ERRO_PADRAO} ${detalhe}` : ERRO_PADRAO })
          return
        }
        try {
          const r = ler(JSON.parse(saida))
          terminar(r ?? { estado: 'erro', mensagem: ERRO_JSON })
        } catch {
          terminar({ estado: 'erro', mensagem: ERRO_JSON })
        }
      })
      filho.stdin.end()
    })
  }

  function transcrever(wav: string, signal?: AbortSignal): Promise<ResultadoTranscricao> {
    return executar<ResultadoTranscricao>(
      [deps.script, deps.modelo, wav, deps.ffmpeg],
      limite,
      (corpo) => {
        const texto = (corpo as { texto?: unknown } | null)?.texto
        return typeof texto === 'string' ? { estado: 'ok', texto } : null
      },
      signal,
    )
  }

  function transcrever_segmentos(arquivo: string, duracao_s: number, signal?: AbortSignal): Promise<ResultadoSegmentos> {
    return executar<ResultadoSegmentos>(
      [deps.script, '--segmentos', deps.modelo, arquivo, deps.ffmpeg],
      limite_segmentos_ms(duracao_s, limite),
      validar_segmentos,
      signal,
    )
  }

  function transcrever_palavras(wav: string, idioma: string, signal?: AbortSignal): Promise<ResultadoPalavras> {
    return executar<ResultadoPalavras>(
      [deps.script, '--palavras', '--idioma', idioma, deps.modelo, wav, deps.ffmpeg],
      limite,
      validar_palavras,
      signal,
    )
  }

  return { transcrever, transcrever_segmentos, transcrever_palavras }
}
