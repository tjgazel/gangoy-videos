// episodio-editavel · 2.1 · Reescrita de uma cena por instrução do usuário.
// Para o alvo 'fala', pede ao modelo do sistema uma fala nova e grava como SUGESTÃO em
// `sugestoes_cena` (a cena não muda até o usuário aceitar). O alvo 'imagem' fica para a 2.2.
import { z } from 'zod'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { Job } from '../fila/fila_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { chamar_ollama_json, listar_cenas, pedido_das_fases, REGRA_APARENCIA, type FuncaoChatOllama } from './enredo'
import { obter_projeto } from '../projetos/projetos'
import { listar_personagens } from '../personagens/personagens'
import { garantir_ingles } from '../traducao/ingles'

export type AlvoReescrita = 'fala' | 'imagem'

export interface DepsReescreverCena {
  banco: DatabaseSync
  chat: FuncaoChatOllama
}

export interface ParametrosReescreverCena {
  projeto_id: string
  ordem: number
  alvo: AlvoReescrita
  instrucao: string
}

export const esquema_resposta_fala = z.object({
  ok: z.literal(true),
  texto_fala: z.string().trim().min(1).max(600),
})

export interface EntradaPromptFala {
  projeto: { titulo: string; descricao: string | null }
  cena: { texto_fala: string | null; falante: string | null; descricao: string }
  anterior?: string | null
  seguinte?: string | null
  instrucao: string
}

export function montar_prompt_reescrever_fala(e: EntradaPromptFala): string {
  const linhas = [
    'Você reescreve a fala de UMA cena de um vídeo narrado, em português do Brasil.',
    `Projeto: ${e.projeto.titulo}`,
    ...(e.projeto.descricao ? [`Descrição do projeto: ${e.projeto.descricao}`] : []),
    `Descrição da cena: ${e.cena.descricao}`,
    `Falante (mantenha): ${e.cena.falante ?? 'narrador'}`,
    ...(e.anterior ? [`Fala da cena anterior: ${e.anterior}`] : []),
    ...(e.seguinte ? [`Fala da cena seguinte: ${e.seguinte}`] : []),
    `Fala atual: ${e.cena.texto_fala ?? '(sem fala)'}`,
    `Instrução do usuário: ${e.instrucao}`,
    '',
    'Regras: escreva a nova fala em português, com até 600 caracteres, mantendo o mesmo falante e a continuidade com as cenas vizinhas.',
    'Responda somente com JSON, sem markdown: {"ok": true, "texto_fala": "..."}',
  ]
  return linhas.join('\n')
}

function ler_parametros(parametros: unknown): ParametrosReescreverCena {
  const p = parametros as Partial<ParametrosReescreverCena> | null
  if (
    !p || typeof p.projeto_id !== 'string' || !p.projeto_id || typeof p.ordem !== 'number' ||
    (p.alvo !== 'fala' && p.alvo !== 'imagem') || typeof p.instrucao !== 'string'
  ) {
    throw new ErroOperacional('O job de reescrita veio incompleto.', 'Peça a reescrita de novo pela cena.')
  }
  return p as ParametrosReescreverCena
}

async function reescrever_fala(deps: DepsReescreverCena, p: ParametrosReescreverCena, signal: AbortSignal): Promise<void> {
  const projeto = obter_projeto(deps.banco, p.projeto_id)
  const cenas = listar_cenas(deps.banco, p.projeto_id)
  const i = cenas.findIndex((c) => c.ordem === p.ordem)
  if (!projeto || i < 0) {
    throw new ErroOperacional('Cena não encontrada.', 'Atualize a lista de cenas.')
  }
  const cena = cenas[i]
  // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
  const modelo = modelo_do_sistema(deps.banco)
  const prompt = montar_prompt_reescrever_fala({
    projeto: { titulo: projeto.titulo, descricao: projeto.descricao },
    cena,
    anterior: cenas[i - 1]?.texto_fala,
    seguinte: cenas[i + 1]?.texto_fala,
    instrucao: p.instrucao,
  })
  // Uma nova tentativa quando a resposta vem fora do formato.
  let valida: z.infer<typeof esquema_resposta_fala> | null = null
  for (let tentativa = 0; tentativa < 2 && !valida; tentativa++) {
    const bruto = await chamar_ollama_json(deps.chat, pedido_das_fases(modelo, prompt), signal)
    const r = esquema_resposta_fala.safeParse(bruto)
    if (r.success) valida = r.data
  }
  if (!valida) {
    throw new ErroOperacional('O modelo não devolveu uma fala válida.', 'Tente de novo com outra instrução ou outro modelo.')
  }
  deps.banco
    .prepare('INSERT OR REPLACE INTO sugestoes_cena (projeto_id, ordem, alvo, conteudo, criado_em) VALUES (?, ?, ?, ?, ?)')
    .run(p.projeto_id, p.ordem, 'fala', JSON.stringify({ texto_fala: valida.texto_fala, antes: cena.texto_fala }), Date.now())
}

// 2.2 · Reescrita da imagem: novo prompt_visual (inglês) e, se a instrução corrigir a aparência de um
// personagem presente, uma proposta de ficha (só sugestão; nem a cena nem a ficha mudam).
export const esquema_resposta_imagem = z.object({
  ok: z.literal(true),
  prompt_visual: z.string().trim().min(1).max(400),
  prompt_visual_pt: z.string().trim().min(1).max(600).optional(),
  ficha: z.object({
    nome: z.string().trim().min(1),
    descricao_visual: z.string().trim().min(1).max(600),
    descricao_visual_en: z.string().trim().min(1).max(600).optional(),
  }).nullable().optional(),
})

export interface EntradaPromptImagem {
  projeto: { titulo: string; descricao: string | null }
  cena: { descricao: string; prompt_visual: string | null; prompt_visual_pt?: string | null; texto_fala: string | null }
  presentes: Array<{ nome: string; descricao_visual: string; descricao_visual_en?: string | null }>
  instrucao: string
}

export function montar_prompt_reescrever_imagem(e: EntradaPromptImagem): string {
  const fichas = e.presentes.length
    ? e.presentes.map((p) => `- ${p.nome}: ${p.descricao_visual} | EN: ${p.descricao_visual_en || '(sem versão em inglês)'}`)
    : ['- (nenhum personagem cadastrado na cena)']
  const linhas = [
    'Você reescreve o prompt de imagem de UMA cena de um vídeo narrado.',
    `Projeto: ${e.projeto.titulo}`,
    ...(e.projeto.descricao ? [`Descrição do projeto: ${e.projeto.descricao}`] : []),
    `Descrição da cena: ${e.cena.descricao}`,
    `Fala da cena: ${e.cena.texto_fala ?? '(sem fala)'}`,
    `Prompt visual atual (inglês): ${e.cena.prompt_visual ?? '(nenhum)'}`,
    `Prompt visual atual (português): ${e.cena.prompt_visual_pt ?? '(nenhum)'}`,
    'Personagens presentes (fichas atuais):',
    ...fichas,
    `Instrução do usuário: ${e.instrucao}`,
    '',
    'Regras:',
    '- O "prompt_visual" deve estar em INGLÊS (English), com até 400 caracteres, e aplicar a instrução do usuário.',
    '- Descreva somente a imagem estática da cena (sujeito, ação, cenário, luz, enquadramento), sem texto nem legenda.',
    '- "ficha": preencha somente se a instrução corrige a aparência física de um personagem presente que deve valer também nas próximas cenas; use o nome exato de um personagem presente e a descrição física corrigida. Caso contrário, use null. ' + REGRA_APARENCIA,
    '- Devolva os dois lados: "prompt_visual_pt" é o mesmo prompt em português; na ficha, "descricao_visual" é em português e "descricao_visual_en" é a mesma descrição em inglês.',
    'Responda somente com JSON, sem markdown: {"ok": true, "prompt_visual": "<English image prompt>", "prompt_visual_pt": "<prompt em português>", "ficha": {"nome": "<personagem presente>", "descricao_visual": "<descrição física corrigida em português>", "descricao_visual_en": "<same description in English>"} ou null}',
  ]
  return linhas.join('\n')
}

const normalizar = (s: string) => s.trim().toLowerCase()

async function reescrever_imagem(deps: DepsReescreverCena, p: ParametrosReescreverCena, signal: AbortSignal): Promise<void> {
  const projeto = obter_projeto(deps.banco, p.projeto_id)
  const cena = listar_cenas(deps.banco, p.projeto_id).find((c) => c.ordem === p.ordem)
  if (!projeto || !cena) {
    throw new ErroOperacional('Cena não encontrada.', 'Atualize a lista de cenas.')
  }
  // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
  const modelo = modelo_do_sistema(deps.banco)
  const nomes = new Set((cena.presentes ?? []).map(normalizar))
  const presentes = listar_personagens(deps.banco, p.projeto_id).filter((x) => nomes.has(normalizar(x.nome)))
  const prompt = montar_prompt_reescrever_imagem({
    projeto: { titulo: projeto.titulo, descricao: projeto.descricao },
    cena,
    presentes: presentes.map((x) => ({ nome: x.nome, descricao_visual: x.descricao_visual, descricao_visual_en: x.descricao_visual_en })),
    instrucao: p.instrucao,
  })
  let valida: z.infer<typeof esquema_resposta_imagem> | null = null
  for (let tentativa = 0; tentativa < 2 && !valida; tentativa++) {
    const bruto = await chamar_ollama_json(deps.chat, pedido_das_fases(modelo, prompt), signal)
    const r = esquema_resposta_imagem.safeParse(bruto)
    if (r.success) valida = r.data
  }
  if (!valida) {
    throw new ErroOperacional('O modelo não devolveu um prompt de imagem válido.', 'Tente de novo com outra instrução ou outro modelo.')
  }
  // A ficha só vale para quem está na cena; nome desconhecido descarta a proposta.
  const alvo = valida.ficha ? presentes.find((x) => normalizar(x.nome) === normalizar(valida.ficha!.nome)) : undefined
  const nomes_presentes = presentes.map((x) => x.nome)
  const ingles = (t: string) => garantir_ingles(deps.chat, modelo, t, nomes_presentes, signal)
  const conteudo: Record<string, unknown> = { prompt_visual: await ingles(valida.prompt_visual), antes: cena.prompt_visual }
  if (valida.prompt_visual_pt) conteudo.prompt_visual_pt = valida.prompt_visual_pt
  if (valida.ficha && alvo) {
    const ficha: Record<string, unknown> = {
      personagem_id: alvo.id,
      nome: alvo.nome,
      descricao_visual: valida.ficha.descricao_visual,
      antes: alvo.descricao_visual,
    }
    if (valida.ficha.descricao_visual_en) ficha.descricao_visual_en = await ingles(valida.ficha.descricao_visual_en)
    conteudo.ficha = ficha
  }
  deps.banco
    .prepare('INSERT OR REPLACE INTO sugestoes_cena (projeto_id, ordem, alvo, conteudo, criado_em) VALUES (?, ?, ?, ?, ?)')
    .run(p.projeto_id, p.ordem, 'imagem', JSON.stringify(conteudo), Date.now())
}

// Manipulador `reescrever_cena`: `{ projeto_id, ordem, alvo, instrucao }`.
export function criar_manipulador_reescrever_cena(deps: DepsReescreverCena): ManipuladorJob {
  return async ({ parametros, reportar, signal }) => {
    const p = ler_parametros(parametros)
    reportar(10, 'Reescrevendo a cena')
    if (p.alvo === 'fala') {
      await reescrever_fala(deps, p, signal)
      return
    }
    await reescrever_imagem(deps, p, signal)
  }
}

export function referencia_reescrita(projeto_id: string, ordem: number, alvo: AlvoReescrita): string {
  return `cena:${projeto_id}:cena_${ordem}:${alvo}`
}

export function enfileirar_reescrita(
  executor: ExecutorJobs, projeto_id: string, ordem: number, alvo: AlvoReescrita, instrucao: string,
): Job {
  const parametros: ParametrosReescreverCena = { projeto_id, ordem, alvo, instrucao }
  return executor.enfileirar({
    nome: 'reescrever_cena',
    prioridade: 'interativo',
    projeto_id,
    referencia: referencia_reescrita(projeto_id, ordem, alvo),
    parametros,
  })
}
