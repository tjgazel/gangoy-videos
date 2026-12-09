// estudar-referencias · 3.2 · D9 · Job `resumir_canal`: lê as fichas dos vídeos selecionados e
// estudados de uma referência, calcula as médias medidas (nulos ignorados) e pede ao LLM local
// (JSON, pt-BR) o padrão, as variações e as lições do canal. Grava a `FichaCanal` e põe a
// referência em `estudada`. O disparo vem do `ao_concluir` do `estudar_video`: quando todos os
// selecionados estão `estudado`, enfileira um `resumir_canal` (sem duplicar pendente/executando).
// Mudar a seleção e estudar de novo dispara outra vez e refaz a ficha só com os selecionados.
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { calcular_num_ctx, construir_pedido_chat, escolher_modelo_visao, type PedidoChatOllama } from '../ollama/servico_ollama'
import { criar_referencias, type Referencias } from './referencias'
import { conteudo_json, modelo_texto_padrao } from './job_estudar_video'
import { listar_jobs, type Job } from '../fila/fila_jobs'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { obter_config } from '../nucleo/banco'
import type { FichaCanal, FichaVideo, Referencia } from '../../compartilhado/contratos/referencias'

export const NOME_JOB_RESUMIR_CANAL = 'resumir_canal'

export interface ParametrosResumirCanal {
  referencia_id: string
}

export interface DepsResumirCanal {
  referencias: Pick<Referencias, 'obter' | 'gravar_ficha_canal' | 'definir_estado'>
  chat: (pedido: PedidoChatOllama, signal?: AbortSignal) => Promise<unknown>
  // D11 · Config `ollama_modelo_texto`, senão o modelo do projeto mais recente, senão o de visão.
  modelo_texto: () => Promise<string | null>
}

export function deps_resumir_canal_padrao(o: {
  banco: DatabaseSync
  url_ollama: string
  chat: DepsResumirCanal['chat']
}): DepsResumirCanal {
  return {
    referencias: criar_referencias({ banco: o.banco }),
    chat: o.chat,
    modelo_texto: async () =>
      modelo_texto_padrao(o.banco) ?? (await escolher_modelo_visao(obter_config(o.banco, 'ollama_modelo_visao'), o.url_ollama)),
  }
}

// Referência do job na fila (correlação e checagem de duplicata).
export function referencia_resumir_canal(referencia_id: string): string {
  return `canal:${referencia_id}`
}

function ler_parametros(parametros: unknown): ParametrosResumirCanal {
  const p = parametros as Partial<ParametrosResumirCanal> | null
  if (typeof p?.referencia_id !== 'string' || !p.referencia_id) {
    throw new ErroOperacional('O job de resumo não indicou a referência.', 'Peça o estudo de novo pela tela Referências.')
  }
  return { referencia_id: p.referencia_id }
}

const arredondar = (v: number): number => Math.round(v * 10) / 10

// Média ignorando nulos; null quando nenhuma ficha tem o valor.
export function media(valores: (number | null | undefined)[]): number | null {
  const v = valores.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  return v.length ? arredondar(v.reduce((a, b) => a + b, 0) / v.length) : null
}

// Só os vídeos selecionados e já estudados (com ficha) entram no resumo.
function fichas_selecionadas(ref: Referencia): FichaVideo[] {
  return ref.videos.filter((v) => v.selecionado && v.estado === 'estudado' && v.ficha).map((v) => v.ficha as FichaVideo)
}

function calcular_medias(fichas: FichaVideo[]): FichaCanal['medias'] {
  return {
    duracao_s: media(fichas.map((f) => f.medidos.duracao_s)) ?? 0,
    cortes_por_minuto: media(fichas.map((f) => f.medidos.cortes_por_minuto)) ?? 0,
    palavras_por_minuto: media(fichas.map((f) => f.medidos.palavras_por_minuto)),
    lufs: media(fichas.map((f) => f.medidos.lufs)),
  }
}

function montar_prompt(fichas: FichaVideo[], medias: FichaCanal['medias']): string {
  const resumo = fichas.map((f, i) => `Vídeo ${i + 1}: ${JSON.stringify({ medidos: f.medidos, descritos: f.descritos, licoes: f.licoes, como_reproduzir: f.como_reproduzir })}`)
  return `Você resume um canal do YouTube usado como referência para produzir vídeos parecidos no app gangoy
(vídeos narrados com imagens geradas por IA, cenas, vozes e trilha). Abaixo estão as fichas de ${fichas.length} vídeo(s)
do canal e as médias medidas.

Médias: ${JSON.stringify(medias)}
${resumo.join('\n')}

Responda SOMENTE com um objeto JSON, em português do Brasil, com os campos:
- "padrao": lista de textos curtos com o que se repete na maioria das fichas (estilo visual, estrutura, tom, ritmo, som);
- "variacoes": lista de textos curtos com o que muda de um vídeo para outro;
- "licoes": lista de lições curtas e práticas para reproduzir o canal no gangoy.`
}

const lista = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean) : []

type DescritosCanal = Pick<FichaCanal, 'padrao' | 'variacoes' | 'licoes'>

// Até 2 pedidos: o segundo só quando o JSON vem inválido (ou sem padrão e lições).
async function pedir_descritos(deps: DepsResumirCanal, modelo: string, prompt: string, signal: AbortSignal): Promise<DescritosCanal> {
  const pedido = construir_pedido_chat(modelo, [{ role: 'user', content: prompt }], {
    formato_json: true, num_ctx: calcular_num_ctx(prompt.length),
  })
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    signal.throwIfAborted()
    let obj: Record<string, unknown> | null = null
    try {
      obj = conteudo_json(await deps.chat(pedido, signal))
    } catch (erro) {
      if (signal.aborted) throw erro
    }
    if (!obj) continue
    const d = { padrao: lista(obj.padrao), variacoes: lista(obj.variacoes), licoes: lista(obj.licoes) }
    if (d.padrao.length && d.licoes.length) return d
  }
  throw new ErroOperacional(
    'O modelo de texto não conseguiu montar a ficha do canal.',
    'Confira se o Ollama está rodando com um modelo de linguagem e estude o canal de novo.',
  )
}

export function criar_manipulador_resumir_canal(deps: DepsResumirCanal): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { referencia_id } = ler_parametros(parametros)
    try {
      const ref = deps.referencias.obter(referencia_id)
      if (!ref) throw new ErroOperacional('A referência não existe mais.', 'Cadastre o canal de novo na tela Referências.')
      const fichas = fichas_selecionadas(ref)
      if (fichas.length === 0) {
        throw new ErroOperacional('Nenhum vídeo selecionado do canal foi estudado.', 'Selecione os vídeos e clique em "Estudar".')
      }
      reportar(10, 'Calculando as médias')
      const medias = calcular_medias(fichas)
      const modelo = await deps.modelo_texto()
      if (!modelo) throw new ErroOperacional('Nenhum modelo de texto do Ollama foi encontrado.', 'Instale um modelo no Ollama e estude de novo.')
      reportar(30, 'Escrevendo a ficha do canal')
      const d = await pedir_descritos(deps, modelo, montar_prompt(fichas, medias), signal)
      signal.throwIfAborted()
      deps.referencias.gravar_ficha_canal(referencia_id, { padrao: d.padrao, variacoes: d.variacoes, medias, licoes: d.licoes })
      deps.referencias.definir_estado(referencia_id, 'estudada')
      reportar(99, 'Ficha do canal gravada')
    } catch (erro) {
      const mensagem = signal.aborted
        ? 'O resumo do canal foi cancelado.'
        : erro instanceof ErroOperacional
          ? erro.message
          : `O resumo do canal falhou: ${erro instanceof Error ? erro.message : String(erro)}`
      if (deps.referencias.obter(referencia_id)) deps.referencias.definir_estado(referencia_id, 'erro', mensagem)
      throw erro
    }
  }
}

// ---- Disparo (D9: o último `estudar_video` do canal enfileira `resumir_canal`) ----

export function canal_pronto_para_resumo(ref: Referencia): boolean {
  const selecionados = ref.videos.filter((v) => v.selecionado)
  return selecionados.length > 0 && selecionados.every((v) => v.estado === 'estudado')
}

function resumo_ativo(banco: DatabaseSync, referencia_id: string): boolean {
  const alvo = referencia_resumir_canal(referencia_id)
  return listar_jobs(banco).some(
    // Só o pendente conta: um resumo já em execução pode ter lido fichas antigas, então o novo entra na fila.
    (j) => j.nome === NOME_JOB_RESUMIR_CANAL && j.referencia === alvo && j.status === 'pendente',
  )
}

// Enfileira `resumir_canal` se todos os selecionados estão estudados e não há outro ativo da referência.
export function enfileirar_resumir_canal_se_pronto(o: {
  banco: DatabaseSync
  referencias: Pick<Referencias, 'obter'>
  executor: ExecutorJobs
  referencia_id: string
}): Job | null {
  const ref = o.referencias.obter(o.referencia_id)
  if (!ref || !canal_pronto_para_resumo(ref) || resumo_ativo(o.banco, o.referencia_id)) return null
  return o.executor.enfileirar({
    nome: NOME_JOB_RESUMIR_CANAL,
    prioridade: 'batch',
    projeto_id: null,
    referencia: referencia_resumir_canal(o.referencia_id),
    parametros: { referencia_id: o.referencia_id },
  })
}

// `ao_concluir` do `estudar_video`: sem executor (testes), não faz nada.
export function criar_ao_concluir_estudo(o: {
  banco: DatabaseSync
  referencias: Pick<Referencias, 'obter'>
  obter_executor?: () => ExecutorJobs
}): (referencia_id: string, video_id: string) => void {
  return (referencia_id) => {
    if (!o.obter_executor) return
    enfileirar_resumir_canal_se_pronto({ banco: o.banco, referencias: o.referencias, executor: o.obter_executor(), referencia_id })
  }
}
