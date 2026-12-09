// estudar-referencias · 3.1 · D9 · Job `estudar_video`: baixa o vídeo (ou usa o arquivo local, D10)
// para `referencias/<ref>/tmp/<video>`, mede montagem, som e fala (D4, D6), descreve os quadros
// (D5), pede ao LLM local a parte descrita da ficha e grava a `FichaVideo` pelo id do vídeo
// (retomar regrava, sem duplicar). Vídeo e áudio são apagados no `finally`; ficam até 12
// miniaturas de 480 px em `referencias/<ref>/quadros/<video>`. Tudo injetável para os testes.
import { rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { caminho_ffprobe, criar_executar_ffmpeg, sondar_duracao, type ExecutarFfmpeg, type FuncaoSondar } from '../nucleo/executar_ffmpeg'
import {
  escolher_instantes_quadros, escolher_miniaturas, extrair_quadros, medir_cenas, medir_som, percentual_trilha,
  type ResultadoSom,
} from './analise_midia'
import { descrever_quadros, MSG_SEM_MODELO_VISAO, type DescricaoVisual } from './descrever_quadros'
import { calcular_num_ctx, construir_pedido_chat, escolher_modelo_visao, type PedidoChatOllama } from '../ollama/servico_ollama'
import type { SegmentoFala, Transcritor } from '../voz/transcritor'
import { criar_referencias, type Referencias } from './referencias'
import { criar_youtube_download } from './youtube_download'
import { caminhos_download } from '../ferramentas/instalar_download'
import { probes_reais } from '../ferramentas/ferramentas'
import { CHAVE_CAMINHO } from '../sistema/workspace'
import { caminho_workspace_padrao } from '../nucleo/caminhos'
import type { FichaVideo, MarcoFicha } from '../../compartilhado/contratos/referencias'
import { obter_config } from '../nucleo/banco'

export const MAX_QUADROS_ANALISE = 40
export const MAX_MINIATURAS = 12
export const LARGURA_MINIATURA = 480
const MAX_CARACTERES_FALA = 12_000

export interface ParametrosEstudarVideo {
  referencia_id: string
  video_id: string
  arquivo_local?: string // relativo a tmp/<video_id> (ou absoluto)
}

export interface DepsEstudarVideo {
  referencias: Pick<Referencias, 'obter' | 'definir_estado_video' | 'gravar_ficha_video' | 'definir_idioma_se_nulo'>
  workspace: () => string
  baixar_video: (id: string, pasta: string, signal?: AbortSignal) => Promise<string>
  executar: ExecutarFfmpeg
  sondar: FuncaoSondar
  transcritor?: Pick<Transcritor, 'transcrever_segmentos'> | null
  chat: (pedido: PedidoChatOllama, signal?: AbortSignal) => Promise<unknown>
  modelo_visao: () => Promise<string | null>
  // Modelo de texto da ficha; null → usa o modelo de visão (ex.: qwen3.5 também escreve texto).
  modelo_texto: () => Promise<string | null>
  ler_arquivo?: (caminho: string) => Promise<Buffer>
  // Ponto de extensão da tarefa 3.2 (enfileirar `resumir_canal`): chamado só no sucesso.
  ao_concluir?: (referencia_id: string, video_id: string) => void | Promise<void>
}

// Config `ollama_modelo_texto` ou, sem ela, o modelo do projeto mais recente (o que o usuário usa no enredo).
export function modelo_texto_padrao(banco: DatabaseSync): string | null {
  const configurado = obter_config(banco, 'ollama_modelo_texto')
  if (configurado && configurado.trim()) return configurado.trim()
  const linha = banco.prepare('SELECT modelo FROM projetos ORDER BY atualizado_em DESC LIMIT 1').get() as
    | { modelo: string }
    | undefined
  return linha?.modelo || null
}

// Dependências reais: workspace atual, ffmpeg do app resolvido a cada uso, yt-dlp do site próprio,
// modelo de visão pela config `ollama_modelo_visao` (D5) e o `chat` do Ollama dos outros jobs.
export function deps_estudar_video_padrao(o: {
  banco: DatabaseSync
  url_ollama: string
  chat: DepsEstudarVideo['chat']
  transcritor?: Pick<Transcritor, 'transcrever_segmentos'> | null
}): DepsEstudarVideo {
  const ffmpeg = (): string => {
    const binario = probes_reais().ffmpeg_binario()
    if (!binario) throw new ErroOperacional('O ffmpeg não está instalado.', 'Instale o ffmpeg no painel Sistema e estude de novo.')
    return binario
  }
  return {
    referencias: criar_referencias({ banco: o.banco }),
    workspace: () => obter_config(o.banco, CHAVE_CAMINHO) ?? caminho_workspace_padrao(),
    baixar_video: (id, pasta, signal) =>
      criar_youtube_download({ caminhos: caminhos_download(), ffmpeg: ffmpeg() }).baixar_video(id, pasta, signal),
    executar: (args, opcoes) => criar_executar_ffmpeg(ffmpeg())(args, opcoes),
    sondar: (arquivo, signal) => sondar_duracao(caminho_ffprobe(ffmpeg()))(arquivo, signal),
    transcritor: o.transcritor ?? null,
    chat: o.chat,
    modelo_visao: () => escolher_modelo_visao(obter_config(o.banco, 'ollama_modelo_visao'), o.url_ollama),
    modelo_texto: async () => modelo_texto_padrao(o.banco),
  }
}

function ler_parametros(parametros: unknown): ParametrosEstudarVideo {
  const p = parametros as Partial<ParametrosEstudarVideo> | null
  if (typeof p?.referencia_id !== 'string' || !p.referencia_id || typeof p.video_id !== 'string' || !p.video_id) {
    throw new ErroOperacional('O job de estudo não indicou a referência e o vídeo.', 'Peça o estudo de novo pela tela Referências.')
  }
  const arquivo_local = typeof p.arquivo_local === 'string' && p.arquivo_local ? p.arquivo_local : undefined
  return { referencia_id: p.referencia_id, video_id: p.video_id, arquivo_local }
}

const arredondar = (v: number, casas = 1): number => Math.round(v * 10 ** casas) / 10 ** casas
const contar_palavras = (t: string): number => t.split(/\s+/).filter(Boolean).length
const fmt_tempo = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

interface Fala { segmentos: SegmentoFala[]; idioma: string | null }

async function medir_fala(deps: DepsEstudarVideo, video: string, duracao: number, signal: AbortSignal): Promise<Fala | null> {
  if (!deps.transcritor) return null
  try {
    const r = await deps.transcritor.transcrever_segmentos(video, duracao, signal)
    return r.estado === 'ok' ? { segmentos: r.segmentos, idioma: r.idioma || null } : null
  } catch (erro) {
    if (signal.aborted) throw erro
    return null
  }
}

// Sem faixa de áudio o ffmpeg falha no `-af`: o som fica nulo e o estudo segue.
async function medir_som_ou_nulo(deps: DepsEstudarVideo, video: string, duracao: number, signal: AbortSignal): Promise<ResultadoSom | null> {
  try {
    return await medir_som(deps.executar, video, duracao, { signal })
  } catch (erro) {
    if (signal.aborted) throw erro
    return null
  }
}

// ---- Parte descrita pelo LLM de texto ----

interface DescritosTexto {
  estrutura: string
  gancho: MarcoFicha | null
  primeira_virada: MarcoFicha | null
  tom: string
  licoes: string[]
  como_reproduzir: string
}

function texto_fala(fala: Fala | null): string {
  if (!fala || fala.segmentos.length === 0) return '(fala não medida: sem transcrição)'
  const linhas = fala.segmentos.map((s) => `[${fmt_tempo(s.inicio)}-${fmt_tempo(s.fim)}] ${s.texto.trim()}`).join('\n')
  return linhas.length > MAX_CARACTERES_FALA ? `${linhas.slice(0, MAX_CARACTERES_FALA)}\n(…transcrição truncada)` : linhas
}

function montar_prompt(medidos: FichaVideo['medidos'], visual: DescricaoVisual, fala: Fala | null): string {
  return `Você estuda um vídeo do YouTube usado como referência para produzir vídeos parecidos no app gangoy
(vídeos narrados com imagens geradas por IA, cenas, vozes e trilha). Abaixo estão os dados MEDIDOS do vídeo,
a descrição visual e a fala com tempos (mm:ss).

Medidos: ${JSON.stringify(medidos)}
Visual: ${JSON.stringify(visual)}
Fala:
${texto_fala(fala)}

Responda SOMENTE com um objeto JSON, em português do Brasil, com os campos:
- "estrutura" (texto): as partes do roteiro em ordem (ex.: gancho, contexto, virada, desfecho);
- "gancho": {"tempo_s": número, "texto": o que prende a atenção no início} ou null se não houver fala;
- "primeira_virada": {"tempo_s": número, "texto": a primeira mudança de rumo} ou null;
- "tom" (texto): o tom da narração e do vídeo;
- "licoes": exatamente 5 lições curtas e práticas para reproduzir o que funciona neste vídeo;
- "como_reproduzir" (texto): como reproduzir este estilo no gangoy (ritmo de cortes, duração das cenas, estilo das imagens, narração, trilha).`
}

export function conteudo_json(resposta: unknown): Record<string, unknown> | null {
  const conteudo: unknown = (resposta as { message?: { content?: unknown } })?.message?.content
  if (typeof conteudo !== 'string') return null
  const limpo = conteudo.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    const obj: unknown = JSON.parse(limpo)
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? (obj as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const texto = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

function marco(v: unknown): MarcoFicha | null {
  const m = v as { tempo_s?: unknown; texto?: unknown } | null
  if (!m || typeof m !== 'object') return null
  const t = typeof m.tempo_s === 'number' ? m.tempo_s : Number(m.tempo_s)
  const txt = texto(m.texto)
  return Number.isFinite(t) && t >= 0 && txt ? { tempo_s: arredondar(t), texto: txt } : null
}

function normalizar(obj: Record<string, unknown>): DescritosTexto {
  const licoes = Array.isArray(obj.licoes) ? obj.licoes.map(texto).filter(Boolean) : []
  return {
    estrutura: Array.isArray(obj.estrutura) ? obj.estrutura.map(texto).filter(Boolean).join(', ') : texto(obj.estrutura),
    gancho: marco(obj.gancho),
    primeira_virada: marco(obj.primeira_virada),
    tom: texto(obj.tom),
    licoes,
    como_reproduzir: texto(obj.como_reproduzir),
  }
}

// Até 2 pedidos: o segundo só quando o JSON vem inválido ou sem exatamente 5 lições. Depois disso
// aceita o melhor que veio (lições cortadas em 5). Nenhum JSON válido → erro em pt-BR.
async function pedir_descritos(deps: DepsEstudarVideo, modelo: string, prompt: string, signal: AbortSignal): Promise<DescritosTexto> {
  const pedido = construir_pedido_chat(modelo, [{ role: 'user', content: prompt }], {
    formato_json: true, num_ctx: calcular_num_ctx(prompt.length),
  })
  let melhor: DescritosTexto | null = null
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    signal.throwIfAborted()
    let obj: Record<string, unknown> | null = null
    try {
      obj = conteudo_json(await deps.chat(pedido, signal))
    } catch (erro) {
      if (signal.aborted) throw erro
    }
    if (!obj) continue
    const d = normalizar(obj)
    if (d.licoes.length === 5) return d
    if (!melhor || d.licoes.length > melhor.licoes.length) melhor = d
  }
  if (!melhor) {
    throw new ErroOperacional(
      'O modelo de texto não conseguiu montar a ficha do vídeo.',
      'Confira se o Ollama está rodando com um modelo de linguagem e estude o vídeo de novo.',
    )
  }
  return { ...melhor, licoes: melhor.licoes.slice(0, 5) }
}

// ---- Manipulador ----

export function criar_manipulador_estudar_video(deps: DepsEstudarVideo): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { referencia_id, video_id, arquivo_local } = ler_parametros(parametros)
    const pasta_ref = path.join(deps.workspace(), 'referencias', referencia_id)
    const pasta_tmp = path.join(pasta_ref, 'tmp', video_id)
    const pasta_quadros = path.join(pasta_ref, 'quadros', video_id)
    deps.referencias.definir_estado_video(referencia_id, video_id, 'estudando')
    try {
      // Retomada: as miniaturas são regravadas do zero.
      rmSync(pasta_quadros, { recursive: true, force: true })
      reportar(1, 'Baixando o vídeo')
      const video = arquivo_local
        ? path.resolve(pasta_tmp, arquivo_local)
        : await deps.baixar_video(video_id, pasta_tmp, signal)
      reportar(10, 'Medindo a montagem')

      const duracao = await deps.sondar(video, signal)
      if (duracao === null || duracao <= 0) {
        throw new ErroOperacional('Não foi possível ler a duração do vídeo.', 'Confira se o arquivo é um vídeo válido e tente de novo.')
      }
      const cenas = await medir_cenas(deps.executar, video, duracao, { signal })
      reportar(20, 'Medindo o som')
      const som = await medir_som_ou_nulo(deps, video, duracao, signal)
      reportar(30, 'Transcrevendo a fala')
      const fala = await medir_fala(deps, video, duracao, signal)
      const segmentos = (fala?.segmentos ?? []).map((s) => ({ inicio_s: s.inicio, fim_s: s.fim }))
      const palavras = fala ? fala.segmentos.reduce((n, s) => n + contar_palavras(s.texto), 0) : 0

      reportar(45, 'Descrevendo os quadros')
      const instantes = escolher_instantes_quadros(cenas.planos, MAX_QUADROS_ANALISE)
      const quadros_analise = await extrair_quadros(deps.executar, video, instantes, path.join(pasta_tmp, 'quadros'), undefined, { signal })
      const modelo_visao = await deps.modelo_visao()
      if (!modelo_visao) throw new ErroOperacional(MSG_SEM_MODELO_VISAO, 'Instale um modelo com visão no Ollama e estude de novo.')
      const visual = await descrever_quadros({
        quadros: quadros_analise,
        modelo: modelo_visao,
        chat: (pedido, _url, s) => deps.chat(pedido, s),
        ler_arquivo: deps.ler_arquivo,
        signal,
        ao_progresso: (feitos, total) => reportar(45 + (30 * feitos) / total),
      })

      reportar(75, 'Guardando as miniaturas')
      const miniaturas = escolher_miniaturas(instantes, MAX_MINIATURAS)
      const arquivos = await extrair_quadros(deps.executar, video, miniaturas, pasta_quadros, LARGURA_MINIATURA, { signal })

      const medidos: FichaVideo['medidos'] = {
        duracao_s: arredondar(duracao, 2),
        planos: cenas.planos.length,
        duracao_media_plano_s: cenas.duracao_media_plano_s,
        cortes_por_minuto: cenas.cortes_por_minuto,
        palavras_por_minuto: fala ? arredondar(palavras / (duracao / 60)) : null,
        idioma: fala?.idioma ?? null,
        lufs: som?.lufs ?? null,
        silencio_percentual: som ? som.silencio_percentual : null,
        trilha_percentual: som ? percentual_trilha(som.serie, segmentos, duracao) : null,
      }

      reportar(85, 'Escrevendo a ficha')
      const modelo_texto = (await deps.modelo_texto()) ?? modelo_visao
      const d = await pedir_descritos(deps, modelo_texto, montar_prompt(medidos, visual, fala), signal)
      const ficha: FichaVideo = {
        medidos,
        descritos: {
          estilo_visual: visual.estilo_visual,
          personagem_fixo: visual.personagem_fixo,
          texto_na_tela: visual.texto_na_tela,
          paleta: visual.paleta,
          estrutura: d.estrutura,
          gancho: d.gancho,
          primeira_virada: d.primeira_virada,
          tom: d.tom,
          transicoes: visual.transicoes,
        },
        fala_medida: fala !== null,
        licoes: d.licoes,
        como_reproduzir: d.como_reproduzir,
        quadros: arquivos.map((a) => path.basename(a)).sort(),
      }
      signal.throwIfAborted()
      deps.referencias.gravar_ficha_video(referencia_id, video_id, ficha)
      if (medidos.idioma) deps.referencias.definir_idioma_se_nulo(referencia_id, medidos.idioma)
      reportar(99, 'Ficha gravada')
      await deps.ao_concluir?.(referencia_id, video_id)
    } catch (erro) {
      const mensagem = signal.aborted
        ? 'O estudo do vídeo foi cancelado.'
        : erro instanceof ErroOperacional
          ? erro.message
          : `O estudo do vídeo falhou: ${erro instanceof Error ? erro.message : String(erro)}`
      deps.referencias.definir_estado_video(referencia_id, video_id, 'erro', mensagem)
      throw erro
    } finally {
      // Vídeo, áudio e quadros de análise só vivem em tmp/<video>: apagados sempre.
      rmSync(pasta_tmp, { recursive: true, force: true })
    }
  }
}
