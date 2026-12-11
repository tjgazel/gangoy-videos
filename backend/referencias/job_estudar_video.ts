// estudar-referencias · 3.1 · D9 · Job `estudar_video`: baixa o vídeo (ou usa o arquivo local, D10)
// para `referencias/<ref>/tmp/<video>`, mede montagem, som e fala (D4, D6), descreve os quadros
// (D5), pede ao LLM local a parte descrita da ficha e grava a `FichaVideo` pelo id do vídeo
// (retomar regrava, sem duplicar). Vídeo e áudio são apagados no `finally`; ficam até 12
// miniaturas de 480 px em `referencias/<ref>/quadros/<video>`. Tudo injetável para os testes.
import { rmdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { caminho_ffprobe, criar_executar_ffmpeg, sondar_duracao, type ExecutarFfmpeg, type FuncaoSondar } from '../nucleo/executar_ffmpeg'
import {
  escolher_instantes_quadros, escolher_miniaturas, extrair_quadros, medir_cenas, medir_som, percentual_trilha,
  type ResultadoSom,
} from './analise_midia'
import { descrever_quadros, type DescricaoVisual } from './descrever_quadros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { calcular_num_ctx, construir_pedido_chat, type PedidoChatOllama } from '../ollama/servico_ollama'
import type { SegmentoFala, Transcritor } from '../voz/transcritor'
import type { MedidorVoz } from '../voz/medidor_voz'
import { limpar_tom_narrador } from './perfil_narrador'
import { medir_narrador, type MedicaoNarrador } from './medir_narrador'
import { criar_referencias, type Referencias } from './referencias'
import { criar_youtube_download } from './youtube_download'
import { caminhos_download } from '../ferramentas/instalar_download'
import { probes_reais } from '../ferramentas/ferramentas'
import { CHAVE_CAMINHO } from '../sistema/workspace'
import { caminho_workspace_padrao } from '../nucleo/caminhos'
import type { FichaVideo, MarcoFicha } from '../../compartilhado/contratos/referencias'
import { genero_pela_altura, sotaque_do_idioma, type PerfilNarrador } from '../../compartilhado/contratos/narrador'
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
  // vozes-das-referencias · 2.1 · Medidor de voz do perfil do narrador; ausente ou nulo = perfil sem altura, gênero e timbre.
  medidor?: Pick<MedidorVoz, 'medir'> | null
  chat: (pedido: PedidoChatOllama, signal?: AbortSignal) => Promise<unknown>
  // modelo-padrao · D3 · O modelo do sistema (visão e texto); sem ele lança o erro de D8.
  modelo: () => string
  ler_arquivo?: (caminho: string) => Promise<Buffer>
  // Ponto de extensão da tarefa 3.2 (enfileirar `resumir_canal`): chamado só no sucesso.
  ao_concluir?: (referencia_id: string, video_id: string) => void | Promise<void>
}

// Dependências reais: workspace atual, ffmpeg do app resolvido a cada uso, yt-dlp do site próprio,
// modelo do sistema (D3) e o `chat` do Ollama dos outros jobs.
export function deps_estudar_video_padrao(o: {
  banco: DatabaseSync
  chat: DepsEstudarVideo['chat']
  transcritor?: Pick<Transcritor, 'transcrever_segmentos'> | null
  medidor?: Pick<MedidorVoz, 'medir'> | null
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
    medidor: o.medidor ?? null,
    chat: o.chat,
    modelo: () => modelo_do_sistema(o.banco),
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

// vozes-das-referencias · 2.1 · Medidas da voz que entram no prompt e no perfil (D2, D3).
interface DadosVoz { altura_hz: number | null; variacao_st: number | null; ppm_fala: number | null }

// Palavras ÷ tempo de fala (soma das durações dos segmentos), em palavras por minuto.
function ritmo_da_fala(fala: Fala): number | null {
  const segundos = fala.segmentos.reduce((n, s) => n + Math.max(0, s.fim - s.inicio), 0)
  const palavras = fala.segmentos.reduce((n, s) => n + contar_palavras(s.texto), 0)
  return segundos > 0 && palavras > 0 ? arredondar(palavras / (segundos / 60)) : null
}

// Sem medidor, o perfil sai sem altura, gênero e timbre (D2); vídeo sem fala não tem perfil.
async function medir_voz_do_narrador(
  deps: DepsEstudarVideo, fala: Fala | null, video: string, duracao: number, pasta: string, signal: AbortSignal,
): Promise<MedicaoNarrador | null> {
  if (!fala || fala.segmentos.length === 0) return null
  const vazia: MedicaoNarrador = { altura_hz: null, variacao_st: null, timbre: null, trechos: 0 }
  if (!deps.medidor) return vazia
  return medir_narrador({
    executar: deps.executar, medidor: deps.medidor, video, duracao_s: duracao, pasta, signal,
    segmentos: fala.segmentos.map((s) => ({ inicio: s.inicio, fim: s.fim })),
  })
}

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
  tom_narrador: string
  licoes: string[]
  como_reproduzir: string
}

const MAX_TOM_NARRADOR = 120

function texto_fala(fala: Fala | null): string {
  if (!fala || fala.segmentos.length === 0) return '(fala não medida: sem transcrição)'
  const linhas = fala.segmentos.map((s) => `[${fmt_tempo(s.inicio)}-${fmt_tempo(s.fim)}] ${s.texto.trim()}`).join('\n')
  return linhas.length > MAX_CARACTERES_FALA ? `${linhas.slice(0, MAX_CARACTERES_FALA)}\n(…transcrição truncada)` : linhas
}

function montar_prompt(medidos: FichaVideo['medidos'], visual: DescricaoVisual, fala: Fala | null, voz: DadosVoz | null): string {
  return `Você estuda um vídeo do YouTube usado como referência para produzir vídeos parecidos no app gangoy
(vídeos narrados com imagens geradas por IA, cenas, vozes e trilha). Abaixo estão os dados MEDIDOS do vídeo,
a descrição visual e a fala com tempos (mm:ss).

Medidos: ${JSON.stringify(medidos)}
Visual: ${JSON.stringify(visual)}
Voz do narrador (medida): ${voz ? JSON.stringify(voz) : 'não medida'}
Fala:
${texto_fala(fala)}

Responda SOMENTE com um objeto JSON, em português do Brasil, com os campos:
- "estrutura" (texto): as partes do roteiro em ordem (ex.: gancho, contexto, virada, desfecho);
- "gancho": {"tempo_s": número, "texto": o que prende a atenção no início} ou null se não houver fala;
- "primeira_virada": {"tempo_s": número, "texto": a primeira mudança de rumo} ou null;
- "tom" (texto): o tom da narração e do vídeo;
- "tom_narrador" (texto): uma frase curta, de até 100 caracteres, só com palavras, sobre como soa a narração (grave ou aguda, calma ou enérgica, séria ou leve), a partir da transcrição e das medidas da voz. Não escreva números nem unidades (nada de Hz, ppm ou semitons) e termine a frase de forma completa;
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
    tom_narrador: limpar_tom_narrador(texto(obj.tom_narrador), MAX_TOM_NARRADOR),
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

function perfil_do_narrador(fala: Fala, medicao: MedicaoNarrador, voz: DadosVoz, tom: string): PerfilNarrador {
  return {
    genero: genero_pela_altura(medicao.altura_hz),
    faixa_etaria: 'adulto',
    altura_hz: medicao.altura_hz,
    variacao_st: medicao.variacao_st,
    ppm_fala: voz.ppm_fala,
    tom,
    sotaque: sotaque_do_idioma(fala.idioma),
    timbre: medicao.timbre,
    trechos: medicao.trechos,
  }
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
      const modelo = deps.modelo()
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
      const medicao = await medir_voz_do_narrador(deps, fala, video, duracao, path.join(pasta_tmp, 'narrador'), signal)
      const dados_voz: DadosVoz | null = fala && medicao
        ? { altura_hz: medicao.altura_hz, variacao_st: medicao.variacao_st, ppm_fala: ritmo_da_fala(fala) }
        : null

      reportar(45, 'Descrevendo os quadros')
      const instantes = escolher_instantes_quadros(cenas.planos, MAX_QUADROS_ANALISE)
      const quadros_analise = await extrair_quadros(deps.executar, video, instantes, path.join(pasta_tmp, 'quadros'), undefined, { signal })
      const visual = await descrever_quadros({
        quadros: quadros_analise,
        modelo,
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
      const d = await pedir_descritos(deps, modelo, montar_prompt(medidos, visual, fala, dados_voz), signal)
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
        narrador: fala && medicao && dados_voz ? perfil_do_narrador(fala, medicao, dados_voz, d.tom_narrador) : null,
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
      // A pasta tmp/ da referência sai junto quando fica vazia (outro vídeo em estudo a mantém).
      try { rmdirSync(path.dirname(pasta_tmp)) } catch { /* não vazia ou já apagada */ }
    }
  }
}
