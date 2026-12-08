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
import { spawn } from 'node:child_process'
import type { FilhoProcesso, FuncaoSpawn } from './servico_tts'

export const TIMEOUT_PADRAO_MS = 2 * 60 * 1000

export type ResultadoTranscricao =
  | { estado: 'ok'; texto: string }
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
  timeout_ms?: number
}

export interface Transcritor {
  transcrever(wav: string, signal?: AbortSignal): Promise<ResultadoTranscricao>
}

const ERRO_PADRAO = 'O transcritor falhou ao ler o áudio.'
const ERRO_TEMPO = 'O transcritor passou do tempo limite e foi encerrado.'
const ERRO_CANCELADO = 'A transcrição foi cancelada.'
const ERRO_JSON = 'Resposta inválida do transcritor Python.'
const ERRO_ABRIR = 'Não foi possível abrir o transcritor Python.'

const spawnar_real: FuncaoSpawn = (binario, args, ops) => spawn(binario, args, ops) as unknown as FilhoProcesso

export function criar_transcritor(deps: DepsTranscritor): Transcritor {
  const spawnar = deps.spawn ?? spawnar_real
  const limite = deps.timeout_ms ?? TIMEOUT_PADRAO_MS

  async function transcrever(wav: string, signal?: AbortSignal): Promise<ResultadoTranscricao> {
    let pronto = false
    try { pronto = await deps.pronto() } catch { pronto = false }
    if (!pronto) return { estado: 'ausente' }
    if (signal?.aborted) return { estado: 'erro', mensagem: ERRO_CANCELADO }

    return new Promise<ResultadoTranscricao>((resolve) => {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        GANGOY_VOZ_LOCAL_SITE: deps.site,
        CUDA_VISIBLE_DEVICES: '',
      }
      let filho: FilhoProcesso
      try {
        filho = spawnar(deps.python, [deps.script, deps.modelo, wav, deps.ffmpeg], { stdio: ['pipe', 'pipe', 'pipe'], env })
      } catch {
        resolve({ estado: 'erro', mensagem: ERRO_ABRIR })
        return
      }
      let saida = ''
      let falha = ''
      let encerrado = false
      const terminar = (r: ResultadoTranscricao): void => {
        if (encerrado) return
        encerrado = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', ao_abortar)
        resolve(r)
      }
      // Timeout e abort matam o processo e resolvem na hora (não esperam o close).
      const ao_abortar = (): void => { filho.kill(); terminar({ estado: 'erro', mensagem: ERRO_CANCELADO }) }
      const timer = setTimeout(() => { filho.kill(); terminar({ estado: 'erro', mensagem: ERRO_TEMPO }) }, limite)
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
          const corpo = JSON.parse(saida) as { texto?: unknown }
          if (typeof corpo?.texto !== 'string') { terminar({ estado: 'erro', mensagem: ERRO_JSON }); return }
          terminar({ estado: 'ok', texto: corpo.texto })
        } catch {
          terminar({ estado: 'erro', mensagem: ERRO_JSON })
        }
      })
      filho.stdin.end()
    })
  }

  return { transcrever }
}
