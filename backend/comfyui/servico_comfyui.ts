// F2 · T-2 · Serviço ComfyUI local (design D-1):
//  - verificar_saude: GET /system_stats → true quando responde, false em falha;
//  - enviar_prompt:   POST /prompt com workflow → prompt_id (ou null);
//  - aguardar:        GET /history/{id} até status.completed (polling; aceita signal,
//                     relogio e ao_poll — executor-jobs D-9);
//  - listar_loras:    GET /api/object_info/LoraLoader → nomes (ou [] em falha).
// As funções aceitam `url_base` para injeção (testes usam servidor fake em
// porta efêmera — nenhum mock de fetch, padrão F0 T-12 com Ollama).
// O ComfyUI é detectado, nunca instalado (ferramentas-ollama spec, C-5).

export const URL_COMFYUI_PADRAO = config_padrao().url_comfyui

import { readFile } from 'node:fs/promises'
import { config_padrao } from '../nucleo/config'
import type { ClasseMovimento } from '../sistema/matriz_sugestoes'
import { ErroOperacional } from '../nucleo/erros'
import { parece_portugues } from '../traducao/ingles'
import { relogio_real, type Relogio } from '../nucleo/relogio'

// Chamada GET defensiva: timeout curto, null em qualquer falha (sem exceção).
async function ler_json(url: string, timeout_ms = 3000): Promise<unknown> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout_ms) })
    if (!res.ok) return null
    return (await res.json()) ?? null
  } catch {
    return null
  }
}

// Retorna true quando o ComfyUI responde em /system_stats, false caso contrário.
export async function verificar_saude(url_base: string = URL_COMFYUI_PADRAO): Promise<boolean> {
  return (await ler_json(`${url_base}/system_stats`, 2000)) !== null
}

// Textos de prompt do workflow: todo `inputs.text` string (CLIPTextEncode, imagem e vídeo).
export function textos_do_workflow(workflow: Record<string, unknown>): string[] {
  const textos: string[] = []
  for (const no of Object.values(workflow)) {
    const inputs = (no as { inputs?: Record<string, unknown> } | null)?.inputs
    const texto = inputs?.text
    if (typeof texto === 'string') textos.push(texto)
  }
  return textos
}

// Barreira: verdadeiro se algum texto parece português. Palavras com inicial maiúscula
// (nomes próprios de personagens) não contam como marcadores.
export function workflow_em_portugues(workflow: Record<string, unknown>): boolean {
  return textos_do_workflow(workflow).some((texto) => {
    const nomes = texto.match(/\p{Lu}[\p{L}\p{N}]*/gu) ?? []
    return parece_portugues(texto, nomes)
  })
}

// POST /prompt → prompt_id (string). Retorna null em qualquer falha.
export async function enviar_prompt(
  workflow: Record<string, unknown>,
  url_base: string = URL_COMFYUI_PADRAO,
): Promise<string | null> {
  if (workflow_em_portugues(workflow)) {
    throw new ErroOperacional('O prompt da cena está em português.', 'Preencha o prompt em inglês da cena e das fichas.')
  }
  try {
    const res = await fetch(`${url_base}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: 'gangoy-videos',
        prompt: workflow,
        frontend_id: 'gangoy-videos',
      }),
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) return null
    const corpo = (await res.json()) as { prompt_id?: string }
    return corpo.prompt_id ?? null
  } catch {
    return null
  }
}

export interface ResultadoComfyUI {
  concluido: boolean
  status_str: string
  saidas: Record<string, unknown> | null
  // movimento-real-comfyui · D10 · exception_message do `execution_error` (só quando há erro).
  mensagem?: string
}

// movimento-real-comfyui · D10 · Mensagem de erro do histórico (`status.messages`), se houver.
function mensagem_de_erro(mensagens: unknown): string | undefined {
  if (!Array.isArray(mensagens)) return undefined
  for (const item of mensagens) {
    if (!Array.isArray(item) || item[0] !== 'execution_error') continue
    const dados = item[1] as { exception_message?: unknown } | null
    if (typeof dados?.exception_message === 'string') return dados.exception_message
  }
  return undefined
}

// movimento-real-comfyui · D10 · Casa "out of memory" ou "OutOfMemory" (sem diferenciar maiúsculas).
export function erro_de_memoria(mensagem: string | undefined): boolean {
  return mensagem !== undefined && /out\s*of\s*memory/i.test(mensagem)
}

// movimento-real-comfyui · D6 · POST /upload/image (multipart) em `input/gangoy`, sobrescrevendo.
// Devolve `gangoy/<nome>` para o `LoadImage`. Falha de rede ou HTTP rejeita com Error.
export async function enviar_imagem(
  caminho: string,
  nome: string,
  url_base: string = URL_COMFYUI_PADRAO,
  signal?: AbortSignal,
): Promise<string> {
  const dados = await readFile(caminho)
  const form = new FormData()
  form.append('image', new Blob([dados], { type: 'image/png' }), nome)
  form.append('subfolder', 'gangoy')
  form.append('type', 'input')
  form.append('overwrite', 'true')
  const timeout = AbortSignal.timeout(30_000)
  const res = await fetch(`${url_base}/upload/image`, {
    method: 'POST',
    body: form,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (!res.ok) throw new Error(`O ComfyUI recusou a imagem (HTTP ${res.status}).`)
  return `gangoy/${nome}`
}

// movimento-real-comfyui · D10 · Devolve os nós que o ComfyUI não conhece (GET /object_info/<nó>:
// 200 com `{}` ou erro HTTP/rede = ausente), na ordem pedida.
export async function nos_presentes(nomes: string[], url_base: string = URL_COMFYUI_PADRAO): Promise<string[]> {
  const ausentes: string[] = []
  for (const no of nomes) {
    const corpo = (await ler_json(`${url_base}/object_info/${encodeURIComponent(no)}`, 5000)) as Record<string, unknown> | null
    if (!corpo || !(no in corpo)) ausentes.push(no)
  }
  return ausentes
}

// GET /history/{id} até completed=true (polling a cada 500 ms; limite padrão ~5 min, ou
// `tempo_limite_ms`). Em timeout: POST /interrupt e concluido=false, status_str="timeout".
const TEMPO_LIMITE_PADRAO_MS = 300_000
export const INTERVALO_POLL_MS = 500

// executor-jobs · D-9 · Opções do polling: `signal` cancela (POST /interrupt + erro de abort),
// `relogio` mede o tempo e espera entre polls (testes usam relógio falso) e `ao_poll` recebe
// o tempo decorrido (ms) a cada poll, para o progresso estimado do job.
export interface OpcoesAguardar {
  signal?: AbortSignal
  relogio?: Relogio
  ao_poll?: (decorrido_ms: number) => void
  // movimento-real-comfyui · 5.3: limite total da espera (padrão ~5 min); o Wan precisa de mais.
  tempo_limite_ms?: number
}

// Pede ao ComfyUI para parar o prompt em execução (falha é ignorada: o job já foi cancelado).
async function interromper(url_base: string): Promise<void> {
  try {
    await fetch(`${url_base}/interrupt`, { method: 'POST', signal: AbortSignal.timeout(3000) })
  } catch {
    // ComfyUI fora do ar: nada a interromper.
  }
}

function erro_abort(): Error {
  const erro = new Error('Renderização cancelada no ComfyUI.')
  erro.name = 'AbortError'
  return erro
}

export async function aguardar(
  prompt_id: string,
  url_base: string = URL_COMFYUI_PADRAO,
  opcoes: OpcoesAguardar = {},
): Promise<ResultadoComfyUI> {
  const { signal, ao_poll } = opcoes
  const relogio = opcoes.relogio ?? relogio_real
  const inicio = relogio.agora()
  // Chamado uma vez só por abort: logo depois lança.
  const verificar_abort = async (): Promise<void> => {
    if (!signal?.aborted) return
    await interromper(url_base)
    throw erro_abort()
  }

  const max_tentativas = Math.ceil((opcoes.tempo_limite_ms ?? TEMPO_LIMITE_PADRAO_MS) / INTERVALO_POLL_MS)
  for (let i = 0; i < max_tentativas; i++) {
    await verificar_abort()
    const corpo = (await ler_json(`${url_base}/history/${prompt_id}`, 5000)) as
      | Record<string, { status?: { completed?: boolean; status_str?: string; messages?: unknown }; outputs?: unknown }>
      | null
    await verificar_abort()
    ao_poll?.(relogio.agora() - inicio)
    if (corpo) {
      const entrada = corpo[prompt_id]
      if (entrada?.status?.completed) {
        return {
          concluido: true,
          status_str: entrada.status.status_str ?? 'success',
          saidas: (entrada.outputs as Record<string, unknown>) ?? null,
        }
      }
      if (entrada?.status?.status_str === 'error') {
        return { concluido: false, status_str: 'error', saidas: null, mensagem: mensagem_de_erro(entrada.status.messages) }
      }
    }
    // A espera acorda também no abort (o relógio remove o listener ao sair).
    await relogio.esperar(INTERVALO_POLL_MS, signal)
  }
  // Sem isto o ComfyUI seguiria ocupando a GPU com um resultado que ninguém vai ler.
  await interromper(url_base)
  return { concluido: false, status_str: 'timeout', saidas: null }
}

// Saídas do ComfyUI variam por nó de saída (SaveImage → images[],
// VHS_VideoCombine → videos[]): procura o primeiro item { filename, type: 'output' }.
export function extrair_arquivo(
  saidas: Record<string, unknown> | null,
): { filename: string; subfolder: string } | null {
  if (!saidas) return null
  for (const saida of Object.values(saidas)) {
    const obj = saida as Record<string, unknown> | null
    if (!obj || typeof obj !== 'object') continue
    for (const valor of Object.values(obj)) {
      if (!Array.isArray(valor)) continue
      for (const item of valor) {
        const arquivo = item as { filename?: unknown; subfolder?: unknown; type?: unknown }
        if (typeof arquivo.filename === 'string' && arquivo.type === 'output') {
          return {
            filename: arquivo.filename,
            subfolder: typeof arquivo.subfolder === 'string' ? arquivo.subfolder : '',
          }
        }
      }
    }
  }
  return null
}

// GET /api/object_info/LoraLoader → lista de nomes de LoRAs (ou [] em falha). O nó do ComfyUI é
// `LoraLoader` (o mesmo do workflow de imagem); `LoadLoRA` não existe e devolvia sempre vazio.
export async function listar_loras(url_base: string = URL_COMFYUI_PADRAO): Promise<string[]> {
  const corpo = (await ler_json(`${url_base}/api/object_info/LoraLoader`, 5000)) as
    | { LoraLoader?: { input?: { required?: { lora_name?: unknown } } } }
    | null
  if (!corpo || typeof corpo !== 'object') return []
  const lista = corpo.LoraLoader?.input?.required?.lora_name
  const array = Array.isArray(lista) ? lista[0] : lista
  if (!Array.isArray(array)) return []
  return (array as unknown[]).filter((l): l is string => typeof l === 'string')
}

// ── auto-abrir-comfyui · T-1.1 (design D-2, D-5) ───────────────────────────
// Probes injetáveis: saude (GET /system_stats via verificar_saude),
// repo_presente/deps_ok (probes já existentes em ferramentas.ts),
// iniciar_processo (spawn do main.py — tarefas 2.x) e aguardar_ms (espera
// injetável; fakes resolvem imediato). Padrão do projeto: fakes, sem mock.
export interface ProbesAutoLigarComfyUI {
  saude(): Promise<boolean>
  repo_presente(): Promise<boolean>
  deps_ok(): Promise<boolean>
  // D-7: classe de movimento sugerida pela matriz (sem GPU utilizável → 'indisponivel').
  classe_movimento(): Promise<ClasseMovimento | 'indisponivel'>
  iniciar_processo(args: string[], opts: Record<string, unknown>): void
  aguardar_ms(ms: number): Promise<void>
  // movimento-real-comfyui · D9/D13: GPU efetiva do ComfyUI, lida a cada início (padrão "0").
  gpu?(): Promise<string>
}

export interface ResultadoAutoLigarComfyUI {
  ligado: boolean
  motivo?: 'repo' | 'sem_gpu' | 'timeout'
}

// D-2: health check antes do spawn, sem lockfile — respondendo em :8188 é a
// instância ativa (no-op). D-4: só lança quando repo + deps pip passam.
// T-2.1 (D-4, D-5, D-6): lançar main.py --cache-none uma única vez (iniciar_processo,
// chamado exatamente 1x — o spawn real detached/unref/stdignore/cwd vem na 3.1)
// e aguardar até saude() virar true. O tempo total é contado somando os ms
// pedidos em cada aguardar_ms (tempo virtual): fakes resolvem imediato e no
// tempo real o setTimeout faz o papel. Timeout de 60 s (injetável via opcoes).
const TEMPO_LIMITE_MS_PADRAO = 60_000
const INTERVALO_ESPERA_MS = 500

export async function auto_ligar_comfyui(
  probes: ProbesAutoLigarComfyUI,
  opcoes?: { tempo_limite_ms?: number },
): Promise<ResultadoAutoLigarComfyUI> {
  if (await probes.saude()) return { ligado: true }
  if (!(await probes.repo_presente()) || !(await probes.deps_ok())) {
    return { ligado: false, motivo: 'repo' }
  }
  // D-7: sem GPU utilizável (indisponivel) → não abrir o ComfyUI: ele rodaria
  // em CPU e competiria com o Ollama (LLM local) por CPU/RAM.
  if ((await probes.classe_movimento()) === 'indisponivel') {
    return { ligado: false, motivo: 'sem_gpu' }
  }
  // D-6: --cache-none desliga o cache de modelo entre prompts — a VRAM precisa
  // liberar após cada render (regra D-6: ComfyUI e Ollama não usam GPU junto).
  // movimento-real-comfyui · D9: --cuda-device com a GPU efetiva; PCI_BUS_ID alinha o índice ao nvidia-smi.
  const gpu = (await probes.gpu?.()) ?? '0'
  probes.iniciar_processo(['main.py', '--cache-none', '--cuda-device', gpu], {
    env: { CUDA_DEVICE_ORDER: 'PCI_BUS_ID' },
  })

  const limite = opcoes?.tempo_limite_ms ?? TEMPO_LIMITE_MS_PADRAO
  let decorrido_ms = 0
  for (;;) {
    await probes.aguardar_ms(INTERVALO_ESPERA_MS)
    decorrido_ms += INTERVALO_ESPERA_MS
    if (await probes.saude()) return { ligado: true }
    if (decorrido_ms >= limite) return { ligado: false, motivo: 'timeout' }
  }
}
