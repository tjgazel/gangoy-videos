// F0 · T-9 · Agendador por GPU (C-6, C-7):
//   - mesmo GPU: jobs em série — um só por vez no mesmo recurso
//   - GPUs distintas: em paralelo — o segundo inicia enquanto o primeiro roda
//   - prioridade: interativo antes de batch (na mesma GPU e entre classes)
// Jobs de mock (`executar`) permitem observar a ordem sem carga real de render;
// a fila real (fila_jobs) alimenta o agendador quando os jobs forem executados.

import type { Gpu } from '../sistema/perfil_recursos'
import { PORTA_BASE_COMFYUI } from '../nucleo/config'

export type PrioridadeAgendamento = 'interativo' | 'batch'

export interface JobAgendamento {
  id: string
  // null = recurso compartilhado (entra na mesma fila única das GPUs "nenhuma")
  gpu: string | null
  prioridade: PrioridadeAgendamento
  executar: () => Promise<void> | void
}

export interface EventoAgendamento {
  evento: 'inicio' | 'fim'
  id: string
}

export interface ResultadoAgendamento {
  // Trilha de ordem (inicio/fim) para os testes observarem série, paralelo e prioridade.
  eventos: EventoAgendamento[]
}

const CHAVE_COMPARTILHADA = 'compartilhada'
const PESO_PRIORIDADE: Record<PrioridadeAgendamento, number> = { interativo: 0, batch: 1 }

export function agendar(jobs: JobAgendamento[]): Promise<ResultadoAgendamento> {
  const eventos: EventoAgendamento[] = []
  const fila_por_gpu = new Map<string, Promise<void>>()
  const promessas: Promise<void>[] = []

  // Sort estável (ES2019+): dentro da mesma prioridade, a ordem de entrada se mantém.
  const ordenados = [...jobs].sort((a, b) => PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade])

  const enfileirar = (job: JobAgendamento): void => {
    const chave = job.gpu ?? CHAVE_COMPARTILHADA
    const anterior = fila_por_gpu.get(chave) ?? Promise.resolve()
    const proximo = anterior
      .catch(() => undefined)
      .then(() => {
        // .catch acima: falha de um job não trava os seguintes da mesma GPU.
        eventos.push({ evento: 'inicio', id: job.id })
        return Promise.resolve(job.executar()).finally(() => {
          eventos.push({ evento: 'fim', id: job.id })
        })
      })
    fila_por_gpu.set(chave, proximo)
    promessas.push(proximo)
  }

  for (const job of ordenados) enfileirar(job)

  // allSettled: um mock que rejeita não derruba o resto da trilha de eventos.
  return Promise.allSettled(promessas).then(() => ({ eventos }))
}

// executor-jobs · D-6 · Chave do worker do recurso: a GPU ou a fila compartilhada.
export function chave_recurso(gpu: string | null): string {
  return gpu ?? CHAVE_COMPARTILHADA
}

// executor-jobs · D-6 · Ordem de prioridade: negativo quando `a` vem antes (interativo antes de batch).
export function comparar_prioridade(a: PrioridadeAgendamento, b: PrioridadeAgendamento): number {
  return PESO_PRIORIDADE[a] - PESO_PRIORIDADE[b]
}

// executor-jobs · D-7 · GPU do job pela posição no perfil ("0", "1"…). Voz vai para a GPU ≠ "0"
// de maior VRAM livre, se houver; enredo (Ollama), exportar e render_video (ffmpeg/Ken Burns,
// CPU) e nomes desconhecidos → null (compartilhada).
// vozes-gratis · 4.4 · `gpu_voz` (chave da tela Sistema) fixa a GPU da voz; ver `gpu_voz_efetiva`.
// kits-e-motores · 3.5 (D7) · Render de imagem e de movimento entram no grupo `comfyui`: a placa
// é decidida pelo executor na hora de começar (`placa_deve_esperar`) e gravada no job. O fundo da capa
// (`render_capa`, pacote-publicacao) e a candidata de referência da ficha (`render_referencia`) também.
// vozes-automaticas · 3.4 (D4) · Jobs que ocupam a placa da voz: a síntese e a voz automática do personagem.
export const NOMES_VOZ: ReadonlySet<string> = new Set(['sintetizar_voz', 'criar_voz_personagem', 'criar_voz_narrador'])
export const GRUPO_COMFYUI = 'comfyui'
export const NOMES_GRUPO_COMFYUI: ReadonlySet<string> = new Set(['render_imagem', 'render_movimento', 'render_capa', 'render_referencia'])

export function escolher_gpu(
  nome: string,
  gpus: ReadonlyArray<Pick<Gpu, 'vram_livre_gb'>>,
  gpu_voz: string | null = null,
): string | null {
  if (gpus.length === 0) return null
  if (NOMES_GRUPO_COMFYUI.has(nome)) return GRUPO_COMFYUI
  if (NOMES_VOZ.has(nome)) return gpu_voz_efetiva(gpus, gpu_voz)
  return null
}

// kits-e-motores · 3.5 (D7) · Regra de espera do grupo. A placa livre `placa` deixa o job `nome`
// para outra placa ocupada Q quando Q o terminaria antes: fim em P = agora + média(nome, P);
// fim em Q = max(agora, início do atual + média(atual, Q)) + média(nome, Q). Média null (sem
// histórico) vale como empate e o empate fica com a placa livre.
export interface PlacaOcupada {
  placa: string
  nome: string
  iniciado_em: number | null
}

export function placa_deve_esperar(entrada: {
  placa: string
  agora: number
  nome: string
  ocupadas: readonly PlacaOcupada[]
  media: (nome: string, placa: string) => number | null
}): boolean {
  const { placa, agora, nome, ocupadas, media } = entrada
  const aqui = media(nome, placa)
  if (aqui === null) return false
  const fim_aqui = agora + aqui
  return ocupadas.some((q) => {
    if (q.placa === placa || q.iniciado_em === null) return false
    const atual = media(q.nome, q.placa)
    const candidato = media(nome, q.placa)
    if (atual === null || candidato === null) return false
    return Math.max(agora, q.iniciado_em + atual) + candidato < fim_aqui
  })
}

// vozes-gratis · 4.4 · Valor da GPU da voz para a tela: um índice que existe nesta máquina, ou
// "auto" (vazio, "auto", inválido ou índice que não existe mais).
export function normalizar_gpu_voz(salva: string | null, total_gpus: number): string {
  return salva !== null && /^\d+$/.test(salva) && Number(salva) < total_gpus ? String(Number(salva)) : 'auto'
}

// vozes-gratis · 4.4 · GPU efetiva da voz (jobs de voz e as duas prévias usam esta função): a GPU
// salva, se existir na máquina; senão a automática, a GPU ≠ "0" de maior VRAM livre (ou "0" se
// houver uma só). Sem GPUs → null.
export function gpu_voz_efetiva(
  gpus: ReadonlyArray<Pick<Gpu, 'vram_livre_gb'>>,
  salva: string | null,
): string | null {
  if (gpus.length === 0) return null
  const escolhida = normalizar_gpu_voz(salva, gpus.length)
  if (escolhida !== 'auto') return escolhida
  let melhor = 0
  for (let i = 1; i < gpus.length; i++) {
    if (melhor === 0 || gpus[i].vram_livre_gb > gpus[melhor].vram_livre_gb) melhor = i
  }
  return String(melhor)
}

// movimento-real-comfyui · D9/D13 · Índice inexistente na máquina (ou inválido) cai para "0".
export function normalizar_gpu_comfyui(indice: string, total_gpus: number): string {
  return /^\d+$/.test(indice) && Number(indice) < total_gpus ? String(Number(indice)) : '0'
}

// kits-e-motores · 3.1 (D6) · Placas do ComfyUI. Precedência: variável GANGOY_GPU_COMFYUI (fixa, lista
// de um item, sem normalizar) > chave `gpus_comfyui` (JSON) válida > padrão (toda GPU com 12 GB ou
// mais; ["0"] se nenhuma). Lista válida: não vazia, índices "0", "1"… existentes e sem repetição.
export const VRAM_MINIMA_COMFYUI_GB = 12

export function validar_gpus_comfyui(valor: unknown, total_gpus: number): string[] | null {
  if (!Array.isArray(valor) || valor.length === 0) return null
  const lista: string[] = []
  for (const item of valor) {
    if (typeof item !== 'string' || !/^\d+$/.test(item) || Number(item) >= total_gpus) return null
    const indice = String(Number(item))
    if (lista.includes(indice)) return null
    lista.push(indice)
  }
  return lista
}

export function gpus_comfyui_padrao(gpus: ReadonlyArray<Pick<Gpu, 'vram_total_gb'>>): string[] {
  const lista = gpus.flatMap((g, i) => (g.vram_total_gb >= VRAM_MINIMA_COMFYUI_GB ? [String(i)] : []))
  return lista.length > 0 ? lista : ['0']
}

export function gpus_comfyui_efetivas(
  config: { gpu_comfyui: string; gpu_comfyui_fixa: boolean },
  salva_json: string | null,
  gpus: ReadonlyArray<Pick<Gpu, 'vram_total_gb'>>,
): string[] {
  if (config.gpu_comfyui_fixa) return [config.gpu_comfyui]
  if (salva_json !== null) {
    let valor: unknown = null
    try {
      valor = JSON.parse(salva_json)
    } catch {
      valor = null
    }
    const lista = validar_gpus_comfyui(valor, gpus.length)
    if (lista) return lista
  }
  return gpus_comfyui_padrao(gpus)
}

// kits-e-motores · 3.8 (D6) · Porta da instância da placa: 8188 + índice da placa (GPU 1 → 8189),
// qualquer que seja a posição na lista; placa fora da lista → null.
export function porta_da_placa(gpu: string, lista: readonly string[]): number | null {
  return lista.includes(gpu) ? PORTA_BASE_COMFYUI + Number(gpu) : null
}

export function url_da_placa(gpu: string, lista: readonly string[]): string | null {
  const porta = porta_da_placa(gpu, lista)
  return porta === null ? null : `http://127.0.0.1:${porta}`
}
