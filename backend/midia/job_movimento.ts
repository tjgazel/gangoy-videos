// movimento-real-comfyui · 4.3/4.4 · Job `render_movimento` (spec movimento-ia): envia a imagem da
// cena ao ComfyUI, roda o workflow img2vid do Wan 2.2 14B, baixa o clipe `.webm`
// por /view e o converte em `video.mp4` com o ffmpeg do app, por gravação atômica (D7).
// Cancelar: o `aguardar` manda POST /interrupt; o `video.mp4` anterior não é tocado.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pasta_cena } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import { duracao_clipe } from './duracao_clipe'
import { criar_executar_ffmpeg, ler_progresso_ffmpeg } from '../nucleo/executar_ffmpeg'
import { total_frames } from './ken_burns'
import { url_comfyui_do_job, type ManipuladorJob } from '../fila/ciclo_job'
import type { Relogio } from '../nucleo/relogio'
import { gravar_atomico } from '../nucleo/gravacao_atomica'
import { converter_erro_permissao } from '../nucleo/permissoes'
import { aguardar, enviar_imagem, enviar_prompt, erro_de_memoria, extrair_arquivo, nos_presentes } from '../comfyui/servico_comfyui'
import { montar_workflow_movimento, quadros_movimento, type ModeloMovimento } from '../comfyui/workflow_movimento'
import { montar_args_conversao, FPS_CONVERSAO } from './conversao_movimento'
import type { Gpu } from '../sistema/perfil_recursos'
import { progresso_estimado } from './job_render_imagem'
import { gravar_assinatura_video } from './assinatura_cena'
import { seed_de_hex } from './prompt_cena'
import {
  executar_video_ken_burns,
  type ApoioVideo,
  type DepsVideoKenBurns,
  type ParametrosRenderVideo,
  TAMANHOS,
} from './job_video_ken_burns'

// Parâmetros do job (gravados pelo `enfileirar_video_cena`): os do Ken Burns + os do movimento.
export type DadosRenderMovimento = ParametrosRenderVideo & {
  modelo: ModeloMovimento
  prompt: string                        // positivo já com o sufixo de movimento (D12)
  negativo: string
  fallback_ken_burns: boolean
}

export interface DepsRenderMovimento extends DepsVideoKenBurns {
  relogio: Relogio
  // D10 · GPUs do perfil de recursos; a VRAM conferida é a da placa gravada no job (3.6, D8).
  listar_gpus: () => Gpu[]
}

// D12 · Tempo esperado de geração, para o progresso estimado (até 85). Wan 2.2 14B com LoRAs de
// 4 passos em 832x480: ~75 s na GPU 0 e ~138 s na GPU 1 (testes-vram.md da kits-e-motores, caso 3).
export const ESPERADO_MS: Record<ModeloMovimento, number> = { wan: 120_000 }
// Limite da espera no ComfyUI; ao estourar, o `aguardar` interrompe o ComfyUI.
export const LIMITE_MS: Record<ModeloMovimento, number> = { wan: 900_000 }

// Requisitos do grafo do motor (D5); os pesos são do kit `video_ia`, checado em rotas_render.
const MOTORES: Record<ModeloMovimento, { nome: string; vram_min_gb: number; nos_exigidos: readonly string[] }> = {
  wan: {
    nome: 'Wan 2.2 14B',
    vram_min_gb: 12,
    nos_exigidos: [
      'UNETLoader', 'LoraLoaderModelOnly', 'ModelSamplingSD3', 'CLIPLoader', 'VAELoader',
      'CLIPTextEncode', 'LoadImage', 'WanImageToVideo', 'KSamplerAdvanced', 'VAEDecode', 'SaveWEBM',
    ],
  },
}

function ler_dados(parametros: unknown): DadosRenderMovimento {
  const d = parametros as Partial<DadosRenderMovimento> | null
  if (
    !d ||
    typeof d.alias !== 'string' ||
    typeof d.workspace !== 'string' ||
    typeof d.ordem !== 'number' ||
    typeof d.seed !== 'string' ||
    typeof d.duracao_cena_s !== 'number' ||
    (d.resolucao !== '720p' && d.resolucao !== '1080p') ||
    // `ltx` vem de jobs gravados antes da kits-e-motores: o único motor agora é o Wan 14B.
    ((d.modelo as string) !== 'ltx' && d.modelo !== 'wan') ||
    typeof d.prompt !== 'string'
  ) {
    throw new ErroOperacional(
      'O job de vídeo por movimento não trouxe os dados da cena.',
      'Gere o vídeo de novo pela etapa Render.',
    )
  }
  return { ...d, modelo: 'wan', negativo: d.negativo ?? '', fallback_ken_burns: d.fallback_ken_burns ?? true } as DadosRenderMovimento
}

function erro_comfyui(mensagem: string, url: string): ErroOperacional {
  return new ErroOperacional(
    mensagem,
    `Confira o painel Ferramentas (ComfyUI deve estar aberto em ${url}) e tente de novo.`,
  )
}

// D3/D10 · Nós nativos exigidos pelo grafo do modelo; nenhum presente = ComfyUI fora do ar.
async function conferir_nos(modelo: ModeloMovimento, url: string): Promise<void> {
  const exigidos = [...MOTORES[modelo].nos_exigidos]
  const ausentes = await nos_presentes(exigidos, url)
  if (ausentes.length === 0) return
  if (ausentes.length === exigidos.length) throw erro_comfyui('O ComfyUI não respondeu.', url)
  throw new ErroOperacional(
    `O ComfyUI não tem os nós de que o ${MOTORES[modelo].nome} precisa: ${ausentes.join(', ')}.`,
    'Atualize o ComfyUI pelo painel Ferramentas e tente de novo.',
  )
}

// D10 · VRAM livre da placa do job abaixo do mínimo do modelo? GPU desconhecida = não barra.
function falta_vram(modelo: ModeloMovimento, placa: string | null, deps: DepsRenderMovimento): boolean {
  if (placa === null || !/^\d+$/.test(placa)) return false
  const gpu = deps.listar_gpus()[Number(placa)]
  return gpu !== undefined && gpu.vram_livre_gb < MOTORES[modelo].vram_min_gb
}

// D10 · Sem memória de vídeo: com fallback gera o Ken Burns (mesmos dados, etapa própria); sem
// fallback, erro com sugestão. Nunca mexe no Ollama.
async function sem_vram(dados: DadosRenderMovimento, apoio: ApoioVideo, deps: DepsRenderMovimento): Promise<number> {
  if (!dados.fallback_ken_burns) {
    throw new ErroOperacional(
      `Faltou memória de vídeo para o ${MOTORES[dados.modelo].nome}.`,
      'Use Ken Burns ou espere o Ollama liberar a GPU.',
    )
  }
  const etapa = 'Ken Burns (sem VRAM)'
  return executar_video_ken_burns(dados, { signal: apoio.signal, reportar: (p) => apoio.reportar(p, etapa) }, deps)
}

async function baixar_clipe(url: string, arquivo: { filename: string; subfolder: string }, destino: string, signal: AbortSignal): Promise<void> {
  const res = await fetch(
    `${url}/view?filename=${encodeURIComponent(arquivo.filename)}` +
      `&subfolder=${encodeURIComponent(arquivo.subfolder)}&type=output`,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(300_000)]) },
  )
  if (!res.ok) throw erro_comfyui('Não foi possível baixar o clipe do ComfyUI.', url)
  const bytes = Buffer.from(await res.arrayBuffer())
  if (signal.aborted) throw new Error('operação cancelada')
  writeFileSync(destino, bytes)
}

// Manipulador `render_movimento` (parâmetros: `DadosRenderMovimento`). Etapas (D12): "Enviando
// imagem" 3 → "Na fila do ComfyUI" 5 → "Gerando movimento" ≤ 85 → "Baixando clipe" 88 →
// "Convertendo" 90–100.
export function criar_manipulador_render_movimento(deps: DepsRenderMovimento): ManipuladorJob {
  return async (apoio) => {
    const { job, parametros, signal, reportar } = apoio
    const dados = ler_dados(parametros)
    // episodio-editavel 1.4: grava `assinatura_video` ao concluir. O fallback Ken Burns (sem VRAM)
    // também conta como vídeo atual do modo `movimento` do projeto (é o melhor que a config rendeu).
    const gravar = (duracao_s: number) => {
      if (deps.banco && job.projeto_id) {
        gravar_assinatura_video(deps.banco, job.projeto_id, dados.ordem, { duracao_s, modo_video: 'movimento', modelo_movimento: dados.modelo })
      }
    }
    // kits-e-motores · 3.6 (D8) · ComfyUI da placa gravada no job.
    const url = url_comfyui_do_job(apoio)
    const binario = deps.ffmpeg_binario()
    if (!binario) {
      throw new ErroOperacional(
        'O ffmpeg não está instalado. Instale-o pelo painel Ferramentas.',
        'Abra o painel Ferramentas, instale o ffmpeg e tente de novo.',
      )
    }
    const pasta = pasta_cena(dados.workspace, dados.alias, dados.ordem)
    const imagem = path.join(pasta, 'imagem.png')
    if (!existsSync(imagem)) {
      throw new ErroOperacional(
        'A cena ainda não tem imagem: gere a imagem antes de gerar o vídeo.',
        'Gere a imagem da cena na etapa Cenas e tente de novo.',
      )
    }
    const wav = path.join(pasta, 'audio.wav')
    const duracao_s = deps.duracao_forcada_s ?? duracao_clipe(existsSync(wav) ? wav : null, dados.duracao_cena_s)

    if (falta_vram(dados.modelo, job.gpu, deps)) {
      gravar(await sem_vram(dados, { reportar, signal }, deps))
      return
    }
    await conferir_nos(dados.modelo, url)

    reportar(3, 'Enviando imagem')
    let imagem_comfy: string
    try {
      imagem_comfy = await enviar_imagem(imagem, `${dados.alias}_cena_${dados.ordem}.png`, url, signal)
    } catch (erro) {
      if (signal.aborted) throw erro
      throw erro_comfyui('O ComfyUI não aceitou a imagem da cena.', url)
    }

    const { quadros, fator } = quadros_movimento(duracao_s)
    const workflow = montar_workflow_movimento({
      modelo: dados.modelo, imagem: imagem_comfy, prompt: dados.prompt, negativo: dados.negativo,
      seed: seed_de_hex(dados.seed), quadros,
    })

    reportar(5, 'Na fila do ComfyUI')
    const prompt_id = await enviar_prompt(workflow, url)
    if (!prompt_id) throw erro_comfyui('O ComfyUI não respondeu ao pedido de vídeo.', url)

    const resultado = await aguardar(prompt_id, url, {
      signal,
      relogio: deps.relogio,
      tempo_limite_ms: LIMITE_MS[dados.modelo],
      ao_poll: (decorrido) =>
        reportar(Math.min(85, progresso_estimado(decorrido, ESPERADO_MS[dados.modelo])), 'Gerando movimento'),
    })
    if (!resultado.concluido && erro_de_memoria(resultado.mensagem)) {
      gravar(await sem_vram(dados, { reportar, signal }, deps))
      return
    }
    if (!resultado.concluido) {
      throw new ErroOperacional(
        `A geração do movimento não foi concluída (status: ${resultado.status_str}).` +
          (resultado.mensagem ? ` ${resultado.mensagem}` : ''),
        'Confira os logs do ComfyUI e tente novamente.',
      )
    }
    const arquivo = extrair_arquivo(resultado.saidas)
    if (!arquivo) throw erro_comfyui('O ComfyUI concluiu, mas não devolveu o clipe.', url)

    mkdirSync(pasta, { recursive: true })
    const webm = path.join(pasta, 'clipe.tmp.webm')
    const { largura, altura } = TAMANHOS[dados.resolucao]
    const frames = total_frames(duracao_s, FPS_CONVERSAO)
    const executar = deps.executar_ffmpeg ?? criar_executar_ffmpeg(binario)
    try {
      reportar(88, 'Baixando clipe')
      await baixar_clipe(url, arquivo, webm, signal)
      reportar(90, 'Convertendo')
      await gravar_atomico(path.join(pasta, 'video.mp4'), async (tmp) => {
        const args = montar_args_conversao({ entrada: webm, saida: tmp, duracao_s, fator, largura, altura })
        await executar(args, {
          signal,
          ao_progresso_linha: (linha) => {
            const p = ler_progresso_ffmpeg(linha, frames)
            if (p !== null) reportar(90 + p / 10, 'Convertendo')
          },
        })
      }, signal)
    } catch (erro) {
      throw converter_erro_permissao(erro)
    } finally {
      rmSync(webm, { force: true })
    }
    gravar(duracao_s)
    reportar(100, 'Vídeo gerado')
  }
}
