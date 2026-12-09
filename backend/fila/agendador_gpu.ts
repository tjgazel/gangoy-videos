// F0 · T-9 · Agendador por GPU (C-6, C-7):
//   - mesmo GPU: jobs em série — um só por vez no mesmo recurso
//   - GPUs distintas: em paralelo — o segundo inicia enquanto o primeiro roda
//   - prioridade: interativo antes de batch (na mesma GPU e entre classes)
// Jobs de mock (`executar`) permitem observar a ordem sem carga real de render;
// a fila real (fila_jobs) alimenta o agendador quando os jobs forem executados.

import type { Gpu } from '../sistema/perfil_recursos'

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

// executor-jobs · D-7 · GPU do job pela posição no perfil ("0", "1"…). Render de imagem e de
// movimento (mesmo worker: nunca disputam o ComfyUI, D9) vão para a GPU do ComfyUI; voz vai
// para a GPU ≠ "0" de maior VRAM livre, se houver; enredo (Ollama), exportar e render_video
// (ffmpeg/Ken Burns, CPU) e nomes desconhecidos → null (compartilhada).
// vozes-gratis · 4.4 · `gpu_voz` (chave da tela Sistema) fixa a GPU da voz; ver `gpu_voz_efetiva`.
export function escolher_gpu(
  nome: string,
  gpus: ReadonlyArray<Pick<Gpu, 'vram_livre_gb'>>,
  gpu_comfyui = '0',
  gpu_voz: string | null = null,
): string | null {
  if (gpus.length === 0) return null
  if (nome === 'render_imagem' || nome === 'render_movimento') return normalizar_gpu_comfyui(gpu_comfyui, gpus.length)
  if (nome === 'sintetizar_voz') return gpu_voz_efetiva(gpus, gpu_voz)
  return null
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

// movimento-real-comfyui · D13 · Precedência: variável GANGOY_GPU_COMFYUI (fixa) > chave `gpu_comfyui`
// da tabela config > "0". Não normaliza: `escolher_gpu` e a rota cuidam do índice inexistente.
export function gpu_comfyui_configurada(
  config: { gpu_comfyui: string; gpu_comfyui_fixa: boolean },
  salva: string | null,
): string {
  return config.gpu_comfyui_fixa ? config.gpu_comfyui : (salva ?? '0')
}
