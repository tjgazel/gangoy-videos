// F2 · T-2 · Serviço ComfyUI local (design D-1):
//  - verificar_saude: GET /system_stats → true quando responde, false em falha;
//  - enviar_prompt:   POST /prompt com workflow → prompt_id (ou null);
//  - aguardar:        GET /history/{id} até status.completed (polling; aceita signal,
//                     relogio e ao_poll — executor-jobs D-9);
// As funções aceitam `url_base` para injeção (testes usam servidor fake em
// porta efêmera — nenhum mock de fetch, padrão F0 T-12 com Ollama).
// O ComfyUI é detectado, nunca instalado (ferramentas-ollama spec, C-5).

export const URL_COMFYUI_PADRAO = config_padrao().url_comfyui

import { readFile } from 'node:fs/promises'
import { config_padrao, PORTA_BASE_COMFYUI } from '../nucleo/config'
import {
  definir_estado_instancia,
  encerrar_porta_comfyui,
  pid_da_porta,
  registrar_pid_comfyui,
  type Encerrador,
} from './processo_comfyui'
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

// kits-e-motores · 3.3 · Detecção do ComfyUI por placa (render-comfyui spec): cada placa da
// lista sonda a porta do seu índice (PORTA_BASE_COMFYUI + índice, 3.8); o geral é "presente" quando
// ao menos uma instância responde. `saude_porta` é injetável (testes).
export type StatusInstancia = 'presente' | 'ausente'
export interface SaudePlacasComfyUI {
  geral: StatusInstancia
  placas: { placa: string; porta: number; status: StatusInstancia }[]
}

export async function verificar_saude_placas(
  placas: readonly string[],
  saude_porta: (porta: number) => Promise<boolean> = (porta) => verificar_saude(`http://127.0.0.1:${porta}`),
  porta_base: number = PORTA_BASE_COMFYUI,
): Promise<SaudePlacasComfyUI> {
  const resultado = await Promise.all(
    placas.map(async (placa) => {
      const porta = porta_base + Number(placa)
      const status: StatusInstancia = (await saude_porta(porta)) ? 'presente' : 'ausente'
      return { placa, porta, status }
    }),
  )
  return { geral: resultado.some((p) => p.status === 'presente') ? 'presente' : 'ausente', placas: resultado }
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

// ── auto-abrir-comfyui · T-1.1 (design D-2, D-5) ───────────────────────────
// Probes injetáveis: saude (GET /system_stats na porta, via verificar_saude),
// repo_presente/deps_ok (probes já existentes em ferramentas.ts),
// iniciar_processo (spawn do main.py; devolve o PID) e aguardar_ms (espera
// injetável; fakes resolvem imediato). Padrão do projeto: fakes, sem mock.
// kits-e-motores · 3.2 (D6): uma instância por placa da lista efetiva (`placas`), porta = 8188 + posição.
export interface ProbesAutoLigarComfyUI {
  saude(porta: number): Promise<boolean>
  repo_presente(): Promise<boolean>
  deps_ok(): Promise<boolean>
  // D-7: classe de movimento sugerida pela matriz (sem GPU utilizável → 'indisponivel').
  classe_movimento(): Promise<ClasseMovimento | 'indisponivel'>
  // Devolve o PID do processo lançado (undefined quando não lançou).
  iniciar_processo(args: string[], opts: Record<string, unknown>): number | undefined | void
  aguardar_ms(ms: number): Promise<void>
  // kits-e-motores · D6: lista efetiva de placas, lida a cada início (padrão ["0"]).
  placas?(): Promise<string[]>
}

export type ResultadoPlacaComfyUI = 'lancado' | 'ja_ativo' | 'falhou' | 'sem_repo'

export interface InstanciaAutoLigada {
  placa: string
  porta: number
  resultado: ResultadoPlacaComfyUI
  erro?: 'timeout' | 'sem_gpu'
}

export interface ResultadoAutoLigarComfyUI {
  instancias: InstanciaAutoLigada[]
}

// D-2: health check antes do spawn, sem lockfile — respondendo na porta é a
// instância ativa (no-op). D-4: só lança quando repo + deps pip passam.
// T-2.1 (D-4, D-5, D-6): lança main.py --cache-none uma única vez por placa e
// aguarda saude() virar true. O tempo é contado somando os ms pedidos em cada
// aguardar_ms (tempo virtual). Timeout de 60 s por placa (injetável via opcoes).
// D6: as placas sobem em série (o 2º lançamento só depois de o 1º responder ou estourar o timeout).
const TEMPO_LIMITE_MS_PADRAO = 60_000
const INTERVALO_ESPERA_MS = 500

// kits-e-motores · 3.8 (D6) · Porta da instância de uma placa: 8188 + índice da placa.
export function porta_comfyui_da_placa(placa: string): number {
  return PORTA_BASE_COMFYUI + Number(placa)
}

export async function auto_ligar_comfyui(
  probes: ProbesAutoLigarComfyUI,
  opcoes?: { tempo_limite_ms?: number },
): Promise<ResultadoAutoLigarComfyUI> {
  return ligar_placas_comfyui((await probes.placas?.()) ?? ['0'], probes, opcoes)
}

// Sobe as instâncias das placas dadas, em série (auto-início e placas que entraram pelo PUT).
export async function ligar_placas_comfyui(
  placas: readonly string[],
  probes: ProbesAutoLigarComfyUI,
  opcoes?: { tempo_limite_ms?: number },
): Promise<ResultadoAutoLigarComfyUI> {
  const instancias: InstanciaAutoLigada[] = []
  // Pré-requisitos comuns, checados uma vez (só se alguma porta não responde).
  let prereq: Promise<'ok' | 'sem_repo' | 'sem_gpu'> | null = null
  const checar_prereq = async (): Promise<'ok' | 'sem_repo' | 'sem_gpu'> => {
    if (!(await probes.repo_presente()) || !(await probes.deps_ok())) return 'sem_repo'
    // D-7: sem GPU utilizável → não abrir: rodaria em CPU e competiria com o Ollama.
    return (await probes.classe_movimento()) === 'indisponivel' ? 'sem_gpu' : 'ok'
  }
  for (const placa of placas) {
    const porta = porta_comfyui_da_placa(placa)
    instancias.push(await ligar_placa(probes, placa, porta, () => (prereq ??= checar_prereq()), opcoes))
  }
  return { instancias }
}

async function ligar_placa(
  probes: ProbesAutoLigarComfyUI,
  placa: string,
  porta: number,
  prereq: () => Promise<'ok' | 'sem_repo' | 'sem_gpu'>,
  opcoes?: { tempo_limite_ms?: number },
): Promise<InstanciaAutoLigada> {
  if (await probes.saude(porta)) {
    definir_estado_instancia(porta, 'ativo')
    return { placa, porta, resultado: 'ja_ativo' }
  }
  const pre = await prereq()
  if (pre === 'sem_repo') {
    definir_estado_instancia(porta, 'parado')
    return { placa, porta, resultado: 'sem_repo' }
  }
  if (pre === 'sem_gpu') {
    definir_estado_instancia(porta, 'erro', 'sem_gpu')
    return { placa, porta, resultado: 'falhou', erro: 'sem_gpu' }
  }
  // D-6: --cache-none libera a VRAM após cada render. D9: --cuda-device com a placa;
  // PCI_BUS_ID alinha o índice ao nvidia-smi. D6 (3.8): --port do índice da placa.
  definir_estado_instancia(porta, 'iniciando')
  const pid = probes.iniciar_processo(
    ['main.py', '--cache-none', '--cuda-device', placa, '--port', String(porta)],
    { env: { CUDA_DEVICE_ORDER: 'PCI_BUS_ID' } },
  )
  if (typeof pid === 'number') registrar_pid_comfyui(porta, pid)

  const limite = opcoes?.tempo_limite_ms ?? TEMPO_LIMITE_MS_PADRAO
  let decorrido_ms = 0
  for (;;) {
    await probes.aguardar_ms(INTERVALO_ESPERA_MS)
    decorrido_ms += INTERVALO_ESPERA_MS
    if (await probes.saude(porta)) {
      definir_estado_instancia(porta, 'ativo')
      return { placa, porta, resultado: 'lancado' }
    }
    if (decorrido_ms >= limite) {
      definir_estado_instancia(porta, 'erro', 'timeout')
      return { placa, porta, resultado: 'falhou', erro: 'timeout' }
    }
  }
}

// ── kits-e-motores · 3.7 · Reinício após instalar nó ───────────────────────
// Percorre a lista efetiva de placas (porta = 8188 + índice da placa): a porta com PID registrado
// (lançada por esta API) é encerrada e só aquela placa é relançada, com a mesma lógica do
// auto-início; a porta que responde sem PID registrado é de fora: não é tocada, só vira aviso.
export interface ResultadoReinicioComfyUI {
  reiniciadas: InstanciaAutoLigada[]
  de_fora: { placa: string; porta: number }[]
}

export async function reiniciar_instancias_lancadas(
  probes: ProbesAutoLigarComfyUI,
  opcoes?: { encerrador?: Encerrador; tempo_limite_ms?: number },
): Promise<ResultadoReinicioComfyUI> {
  const placas = (await probes.placas?.()) ?? ['0']
  const resultado: ResultadoReinicioComfyUI = { reiniciadas: [], de_fora: [] }
  // Pré-requisitos já valeram no lançamento original; ainda assim checados uma vez se preciso.
  let prereq: Promise<'ok' | 'sem_repo' | 'sem_gpu'> | null = null
  const checar_prereq = async (): Promise<'ok' | 'sem_repo' | 'sem_gpu'> => {
    if (!(await probes.repo_presente()) || !(await probes.deps_ok())) return 'sem_repo'
    return (await probes.classe_movimento()) === 'indisponivel' ? 'sem_gpu' : 'ok'
  }
  for (const placa of placas) {
    const porta = porta_comfyui_da_placa(placa)
    if (pid_da_porta(porta) !== null) {
      await encerrar_porta_comfyui(porta, opcoes?.encerrador)
      resultado.reiniciadas.push(await ligar_placa(probes, placa, porta, () => (prereq ??= checar_prereq()), opcoes))
    } else if (await probes.saude(porta)) {
      resultado.de_fora.push({ placa, porta })
    }
  }
  return resultado
}

// Ponto do `apos_instalar_no` (rotas de kits): reinicia o que a API lançou e devolve o aviso
// para as instâncias de fora (undefined quando não há nenhuma). Falha no reinício vira aviso.
export async function aviso_apos_instalar_no(
  no: { nome: string },
  probes: ProbesAutoLigarComfyUI,
  opcoes?: { encerrador?: Encerrador; tempo_limite_ms?: number },
): Promise<string | undefined> {
  try {
    const { reiniciadas, de_fora } = await reiniciar_instancias_lancadas(probes, opcoes)
    const avisos: string[] = []
    if (de_fora.length > 0) {
      const portas = de_fora.map((i) => i.porta).join(', ')
      const plural = de_fora.length > 1
      avisos.push(
        `Reinicie o ComfyUI para usar o nó ${no.nome}: ${plural ? 'as instâncias das portas' : 'a instância da porta'} ${portas} não ${plural ? 'foram abertas' : 'foi aberta'} pelo app.`,
      )
    }
    const falhas = reiniciadas.filter((i) => i.resultado === 'falhou' || i.resultado === 'sem_repo')
    if (falhas.length > 0) {
      avisos.push(`O ComfyUI da porta ${falhas.map((i) => i.porta).join(', ')} não voltou depois do reinício. Veja a tela Sistema.`)
    }
    return avisos.length > 0 ? avisos.join(' ') : undefined
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return `Não foi possível reiniciar o ComfyUI depois de instalar o nó ${no.nome} (${msg}). Reinicie o ComfyUI para usar o nó.`
  }
}
