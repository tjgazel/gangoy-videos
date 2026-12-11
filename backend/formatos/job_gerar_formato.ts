// formatos · 4.2 (D2) · Job `gerar_formato`: monta um formato a partir de 1 a 3 referências estudadas. Os números
// (ppm, duração, promessa) vêm das fichas sem IA (`medidas_referencias`); o resto, o Ollama devolve num JSON validado
// pelo mesmo zod do formato (uma nova tentativa com o erro; falhando de novo, o job termina em erro). Grava com origem
// `referencias`, `referencias_ids` e `origem_campos` `medido`/`ia`. O modelo é o do sistema, lido na entrada.
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { calcular_num_ctx, construir_pedido_chat, type PedidoChatOllama } from '../ollama/servico_ollama'
import { criar_referencias, type Referencias } from '../referencias/referencias'
import { conteudo_json } from '../referencias/job_estudar_video'
import { criar_formatos, type Formatos } from './formatos'
import { medir_referencias, type MedidasFormato } from './medidas_referencias'
import { CAMINHOS_FORMATO, dados_formato_schema, type DadosFormato, type OrigemCampos } from '../../compartilhado/contratos/formato'
import type { FichaCanal, FichaVideo, Referencia } from '../../compartilhado/contratos/referencias'

export const NOME_JOB_GERAR_FORMATO = 'gerar_formato'

export interface DepsGerarFormato {
  referencias: Pick<Referencias, 'obter'>
  formatos: Pick<Formatos, 'criar_de_referencias'>
  chat: (pedido: PedidoChatOllama, signal?: AbortSignal) => Promise<unknown>
  // modelo-padrao · D3 · O modelo do sistema; sem ele lança o erro padrão.
  modelo: () => string
}

export function deps_gerar_formato_padrao(o: { banco: DatabaseSync; chat: DepsGerarFormato['chat'] }): DepsGerarFormato {
  return {
    referencias: criar_referencias({ banco: o.banco }),
    formatos: criar_formatos({ banco: o.banco }),
    chat: o.chat,
    modelo: () => modelo_do_sistema(o.banco),
  }
}

/** Fichas da referência: dos vídeos estudados e, se houver, a do canal. */
export function fichas_da_referencia(ref: Referencia): { videos: FichaVideo[]; canal: FichaCanal | null } {
  const videos = ref.videos.filter((v) => v.ficha && (ref.tipo !== 'canal' || v.selecionado)).map((v) => v.ficha as FichaVideo)
  return { videos, canal: ref.ficha_canal }
}

export const tem_ficha = (ref: Referencia): boolean => {
  const f = fichas_da_referencia(ref)
  return f.canal !== null || f.videos.length > 0
}

function ler_ids(parametros: unknown): string[] {
  const ids = (parametros as { referencias_ids?: unknown } | null)?.referencias_ids
  if (!Array.isArray(ids) || ids.length === 0 || ids.some((i) => typeof i !== 'string')) {
    throw new ErroOperacional('O job do formato não indicou as referências.', 'Escolha as referências na Biblioteca e gere o formato de novo.')
  }
  return ids as string[]
}

const CAMPOS_PEDIDOS = `{
  "forma": { "gancho": "como o vídeo abre", "promessa_s": inteiro 5-60, "fechamento": "como o vídeo fecha", "ppm": inteiro 100-200, "duracao_min": inteiro 3-10 },
  "corpo": { "tipo": "livre" | "lista" | "cronologia" | "misterio", "orientacao": "como organizar o miolo" },
  "falas": "dialogo" | "so_narrador",
  "tom": "texto curto",
  "licoes": [até 5 lições curtas],
  "estilo_cena": { "proporcao_grafico": 0 a 0.5, "proporcao_video_ia": 0 a 0.3, "graficos": [de "cartela", "numero", "citacao", "lista"], "clima_musica": "texto curto", "efeitos": "nenhum" | "poucos" | "frequentes" }
}`

function montar_prompt(refs: Referencia[], medidas: MedidasFormato): string {
  const blocos = refs.map((r) => {
    const { videos, canal } = fichas_da_referencia(r)
    const canal_txt = canal ? `Ficha do canal: ${JSON.stringify({ padrao: canal.padrao, variacoes: canal.variacoes, licoes: canal.licoes })}\n` : ''
    const videos_txt = videos.map((v, i) => `Vídeo ${i + 1}: ${JSON.stringify({ medidos: { trilha_percentual: v.medidos.trilha_percentual }, descritos: v.descritos, licoes: v.licoes })}`).join('\n')
    return `Referência "${r.nome}"\n${canal_txt}${videos_txt}`
  })
  return `Você define o formato de uma série de vídeos do app gangoy (narrados, com imagens geradas por IA, cenas, vozes e trilha)
a partir de referências estudadas. Abaixo estão as fichas (padrão, variações, lições, estrutura, gancho, tom, transições, texto na tela e trilha).

${blocos.join('\n\n')}

Valores já medidos (use exatamente estes): ${JSON.stringify(medidas)}

Responda SOMENTE com um objeto JSON, em português do Brasil, neste formato:
${CAMPOS_PEDIDOS}`
}

function aplicar_medidas(obj: Record<string, unknown>, medidas: MedidasFormato): Record<string, unknown> {
  const forma = obj.forma && typeof obj.forma === 'object' ? { ...(obj.forma as Record<string, unknown>) } : null
  if (!forma) return obj
  for (const [caminho, valor] of Object.entries(medidas)) forma[caminho.split('.')[1]] = valor
  return { ...obj, forma }
}

// Até 2 pedidos: o segundo leva o erro da primeira resposta no prompt.
async function pedir_dados(deps: DepsGerarFormato, modelo: string, prompt: string, medidas: MedidasFormato, signal: AbortSignal): Promise<DadosFormato> {
  let erro_anterior = ''
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    signal.throwIfAborted()
    const texto = erro_anterior ? `${prompt}\n\nA resposta anterior foi inválida (${erro_anterior}). Corrija e responda de novo só com o JSON.` : prompt
    const pedido = construir_pedido_chat(modelo, [{ role: 'user', content: texto }], { formato_json: true, num_ctx: calcular_num_ctx(texto.length) })
    let obj: Record<string, unknown> | null = null
    try {
      obj = conteudo_json(await deps.chat(pedido, signal))
    } catch (erro) {
      if (signal.aborted) throw erro
    }
    if (!obj) { erro_anterior = 'não era um objeto JSON'; continue }
    const lido = dados_formato_schema.safeParse(aplicar_medidas(obj, medidas))
    if (lido.success) return lido.data
    erro_anterior = lido.error.issues.map((i) => `${i.path.join('.') || 'raiz'}: ${i.message}`).join('; ').slice(0, 400)
  }
  throw new ErroOperacional(
    'O modelo de texto não conseguiu montar o formato.',
    'Confira se o Ollama está rodando com um modelo de linguagem e gere o formato de novo.',
  )
}

export function criar_manipulador_gerar_formato(deps: DepsGerarFormato): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const ids = ler_ids(parametros)
    const modelo = deps.modelo()
    const refs = ids.map((id) => deps.referencias.obter(id))
    if (refs.some((r) => !r || !tem_ficha(r))) {
      throw new ErroOperacional('Uma das referências não existe ou ainda não tem ficha.', 'Estude a referência na tela Referências e gere o formato de novo.')
    }
    const lidas = refs as Referencia[]
    reportar(10, 'Medindo as referências')
    const fichas = lidas.map(fichas_da_referencia)
    const medidas = medir_referencias({
      videos: fichas.flatMap((f) => f.videos),
      canais: fichas.flatMap((f) => (f.videos.length === 0 && f.canal ? [f.canal] : [])),
    })
    reportar(30, 'Escrevendo o formato')
    const dados = await pedir_dados(deps, modelo, montar_prompt(lidas, medidas), medidas, signal)
    signal.throwIfAborted()
    const origem_campos = Object.fromEntries(CAMINHOS_FORMATO.map((c) => [c, c in medidas ? 'medido' : 'ia'])) as OrigemCampos
    const nomes = lidas.map((r) => r.nome).join(' + ')
    deps.formatos.criar_de_referencias({
      nome: `Formato de ${nomes}`.slice(0, 80),
      descricao: `Gerado a partir de ${lidas.length} referência(s).`,
      referencias_ids: ids,
      dados,
      origem_campos,
    })
    reportar(99, 'Formato gravado')
  }
}
