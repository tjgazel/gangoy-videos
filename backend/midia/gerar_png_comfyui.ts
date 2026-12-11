// referencias-visuais · 3.3 (D5) · Miolo comum dos jobs de imagem do ComfyUI: envia o grafo, espera a conclusão
// (polling de /history), baixa o PNG por /view e o devolve. Quem chama grava o arquivo e o que mais precisar.
import { extrair_arquivo, enviar_prompt, aguardar } from '../comfyui/servico_comfyui'
import { url_comfyui_do_job, type ApoioJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import type { Relogio } from '../nucleo/relogio'

// Progresso estimado do ComfyUI: só o /history confirma o fim, então o tempo decorrido vira
// `min(90, 10 + 80 × decorrido / esperado)`, com 30 s esperados por imagem.
export const ESPERADO_IMAGEM_MS = 30_000

export function progresso_estimado(decorrido_ms: number, esperado_ms: number): number {
  return Math.min(90, 10 + (80 * decorrido_ms) / esperado_ms)
}

// Etapas: "Gerando imagem" (estimado, ≤ 90) → "Salvando arquivo" (95). Quem chama reporta "Na fila do ComfyUI" (5) antes.
// Devolve null quando o job foi cancelado durante o download (nada deve ser gravado).
export async function gerar_png_comfyui(
  apoio: Pick<ApoioJob, 'job' | 'url_comfyui' | 'signal' | 'reportar'>,
  workflow: Record<string, unknown>,
  relogio: Relogio,
): Promise<Buffer | null> {
  const { signal, reportar } = apoio
  // kits-e-motores · 3.6 (D8) · ComfyUI da placa gravada no job.
  const url_comfyui = url_comfyui_do_job(apoio)

  const prompt_id = await enviar_prompt(workflow, url_comfyui)
  if (!prompt_id) {
    throw new ErroOperacional(
      'O ComfyUI não respondeu ao pedido de renderização.',
      `Confira o painel Ferramentas (ComfyUI deve estar aberto em ${url_comfyui}) e tente de novo.`,
    )
  }

  const resultado = await aguardar(prompt_id, url_comfyui, {
    signal,
    relogio,
    ao_poll: (decorrido) => reportar(progresso_estimado(decorrido, ESPERADO_IMAGEM_MS), 'Gerando imagem'),
  })
  if (!resultado.concluido) {
    throw new ErroOperacional(
      `A renderização da imagem não foi concluída (status: ${resultado.status_str}).`,
      'Confira os logs do ComfyUI e a memória da GPU, e tente novamente.',
    )
  }

  const arquivo = extrair_arquivo(resultado.saidas)
  if (!arquivo) {
    throw new ErroOperacional(
      'O ComfyUI concluiu, mas não devolveu o arquivo da imagem.',
      'Verifique o workflow de geração de imagens no ComfyUI e tente novamente.',
    )
  }

  reportar(95, 'Salvando arquivo')
  const res = await fetch(
    `${url_comfyui}/view?filename=${encodeURIComponent(arquivo.filename)}` +
      `&subfolder=${encodeURIComponent(arquivo.subfolder)}&type=output`,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]) },
  )
  if (!res.ok) {
    throw new ErroOperacional(
      'Não foi possível baixar a imagem do ComfyUI.',
      'Verifique o espaço em disco na instalação do ComfyUI e tente novamente.',
    )
  }
  const bytes = Buffer.from(await res.arrayBuffer())
  return signal.aborted ? null : bytes
}
