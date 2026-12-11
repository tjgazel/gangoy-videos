// vozes-automaticas · 2.1 · Medidor de voz (design D1).
// Abre `ferramentas/tts/medir_voz.py <wav>` a cada chamada (CPU, sem VRAM). O script devolve
// na stdout {"f0_mediana_hz": number|null, "mfcc": number[38], "duracao_s": number}; a decisão
// (faixas, semelhança) fica em checagem_voz.ts. Mesmo Python e mesmo env do transcritor:
// PYTHONIOENCODING=utf-8, GANGOY_VOZ_LOCAL_SITE com a pasta de pacotes, CUDA_VISIBLE_DEVICES=''.
// `medir` NUNCA lança: não instalado → {estado:'ausente'}; qualquer falha (exit ≠ 0, JSON fora
// do formato, erro ao abrir, timeout, abort) → {estado:'erro', mensagem} em pt-BR.
import { spawn } from 'node:child_process'
import type { FilhoProcesso, FuncaoSpawn } from './servico_tts'

export const TIMEOUT_MEDIDOR_MS = 2 * 60 * 1000
export const TAMANHO_MFCC = 38

export interface MedidasVoz {
  f0_mediana_hz: number | null
  // vozes-das-referencias · 1.2 · Intervalo interquartil do F0 em semitons (entonação); ausente nas medidas antigas.
  f0_variacao_st?: number | null
  mfcc: number[]
  duracao_s: number
}

export type ResultadoMedicao =
  | { estado: 'ok'; medidas: MedidasVoz }
  | { estado: 'ausente' }
  | { estado: 'erro'; mensagem: string }

export interface DepsMedidorVoz {
  spawn?: FuncaoSpawn
  python: string
  script: string
  site: string
  pronto: () => boolean | Promise<boolean>
  timeout_ms?: number
}

export interface MedidorVoz {
  medir(wav: string, signal?: AbortSignal): Promise<ResultadoMedicao>
}

const ERRO_PADRAO = 'O medidor de voz falhou ao ler o áudio.'
const ERRO_TEMPO = 'O medidor de voz passou do tempo limite e foi encerrado.'
const ERRO_CANCELADO = 'A medição da voz foi cancelada.'
const ERRO_JSON = 'Resposta inválida do medidor de voz Python.'
const ERRO_ABRIR = 'Não foi possível abrir o medidor de voz Python.'

const spawnar_real: FuncaoSpawn = (binario, args, ops) => spawn(binario, args, ops) as unknown as FilhoProcesso

/** Valida o JSON do script; null quando fora do formato. */
export function validar_medidas(corpo: unknown): MedidasVoz | null {
  if (!corpo || typeof corpo !== 'object') return null
  const c = corpo as { f0_mediana_hz?: unknown; f0_variacao_st?: unknown; mfcc?: unknown; duracao_s?: unknown }
  const f0 = c.f0_mediana_hz
  if (f0 !== null && (typeof f0 !== 'number' || !Number.isFinite(f0))) return null
  if (typeof c.duracao_s !== 'number' || !Number.isFinite(c.duracao_s)) return null
  if (!Array.isArray(c.mfcc) || c.mfcc.length !== TAMANHO_MFCC) return null
  if (!c.mfcc.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  const variacao = c.f0_variacao_st
  if (variacao !== undefined && variacao !== null && (typeof variacao !== 'number' || !Number.isFinite(variacao))) return null
  return {
    f0_mediana_hz: f0 as number | null,
    ...(variacao !== undefined ? { f0_variacao_st: variacao as number | null } : {}),
    mfcc: c.mfcc as number[],
    duracao_s: c.duracao_s,
  }
}

export function criar_medidor_voz(deps: DepsMedidorVoz): MedidorVoz {
  const spawnar = deps.spawn ?? spawnar_real
  const limite = deps.timeout_ms ?? TIMEOUT_MEDIDOR_MS

  async function medir(wav: string, signal?: AbortSignal): Promise<ResultadoMedicao> {
    let pronto = false
    try { pronto = await deps.pronto() } catch { pronto = false }
    if (!pronto) return { estado: 'ausente' }
    if (signal?.aborted) return { estado: 'erro', mensagem: ERRO_CANCELADO }

    return new Promise<ResultadoMedicao>((resolve) => {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        GANGOY_VOZ_LOCAL_SITE: deps.site,
        CUDA_VISIBLE_DEVICES: '',
      }
      let filho: FilhoProcesso
      try {
        filho = spawnar(deps.python, [deps.script, wav], { stdio: ['pipe', 'pipe', 'pipe'], env })
      } catch {
        resolve({ estado: 'erro', mensagem: ERRO_ABRIR })
        return
      }
      let saida = ''
      let falha = ''
      let encerrado = false
      const terminar = (r: ResultadoMedicao): void => {
        if (encerrado) return
        encerrado = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', ao_abortar)
        resolve(r)
      }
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
          const medidas = validar_medidas(JSON.parse(saida))
          terminar(medidas ? { estado: 'ok', medidas } : { estado: 'erro', mensagem: ERRO_JSON })
        } catch {
          terminar({ estado: 'erro', mensagem: ERRO_JSON })
        }
      })
      filho.stdin.end()
    })
  }

  return { medir }
}
