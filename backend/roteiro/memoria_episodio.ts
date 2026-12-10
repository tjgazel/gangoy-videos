// episodio-concluido-e-continuacao · 1.5 e 1.6 · Memória do episódio (D4) e memória no prompt do bloco (D5).
// O job `memoria_episodio` pede ao modelo do sistema um resumo curto do episódio concluído e grava em
// `episodios.memoria`; `memoria_ate` junta as memórias dos episódios concluídos para o prompt do bloco.
import { z } from 'zod'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { chamar_ollama_json, pedido_das_fases, type FuncaoChatOllama } from './enredo'
import { obter_projeto } from '../projetos/projetos'

export const MEMORIA_MAXIMO = 2000
export const CENAS_MAXIMO_CARACTERES = 12000
export const MEMORIA_ATE_MAXIMO = 8000

export interface DepsMemoriaEpisodio {
  banco: DatabaseSync
  chat: FuncaoChatOllama
}

// Memória acima de 2.000 caracteres é cortada, não recusada.
export const esquema_resposta_memoria = z.object({
  ok: z.literal(true),
  memoria: z.string().trim().min(1).transform((m) => m.slice(0, MEMORIA_MAXIMO).trim()),
})

export interface CenaMemoria {
  falante: string | null
  texto_fala: string | null
  descricao: string
}

export interface EntradaPromptMemoria {
  projeto: { titulo: string }
  episodio: { numero: number; titulo: string; resumo: string }
  memorias_anteriores: string
  cenas: CenaMemoria[]
}

// Cada cena vira `falante: fala — descrição` (sem fala: só a descrição). Acima do limite, mantém o
// começo e o fim do episódio com "[…]" no meio: a abertura situa a história e o fim é o que mais pesa
// para o que ficou em aberto.
export function texto_das_cenas(cenas: CenaMemoria[], limite: number = CENAS_MAXIMO_CARACTERES): string {
  const texto = cenas
    .map((c) => (c.texto_fala?.trim() ? `${c.falante?.trim() || 'narrador'}: ${c.texto_fala.trim()} — ${c.descricao}` : c.descricao))
    .join('\n')
  if (texto.length <= limite) return texto
  const marca = '\n[…]\n'
  const util = limite - marca.length
  const inicio = Math.floor(util / 2)
  return texto.slice(0, inicio) + marca + texto.slice(texto.length - (util - inicio))
}

export function montar_prompt_memoria(e: EntradaPromptMemoria): string {
  return [
    'Você escreve a memória de um episódio de uma história em vídeo, em português do Brasil, para que os próximos episódios continuem sem se contradizer.',
    `Projeto: ${e.projeto.titulo}`,
    `Episódio ${e.episodio.numero} ("${e.episodio.titulo}"): ${e.episodio.resumo}`,
    '',
    'Memória dos episódios anteriores (não a repita):',
    e.memorias_anteriores.trim() !== '' ? e.memorias_anteriores : '(nenhuma: este é o primeiro episódio)',
    '',
    `Cenas do episódio ${e.episodio.numero}:`,
    texto_das_cenas(e.cenas),
    '',
    `Escreva uma memória com até ${MEMORIA_MAXIMO} caracteres, em três partes curtas, nesta ordem:`,
    'O que aconteceu: os fatos principais deste episódio.',
    'Como ficaram os personagens: situação, estado e relações de cada um ao final.',
    'O que ficou em aberto: perguntas, promessas e conflitos que o próximo episódio deve retomar.',
    'Responda somente com JSON, sem markdown: {"ok": true, "memoria": "..."}',
  ].join('\n')
}

function ler_parametros(parametros: unknown): { projeto_id: string; numero: number } {
  const p = parametros as { projeto_id?: unknown; numero?: unknown } | null
  if (!p || typeof p.projeto_id !== 'string' || !p.projeto_id || typeof p.numero !== 'number') {
    throw new ErroOperacional('O job de memória veio incompleto.', 'Conclua o episódio de novo.')
  }
  return { projeto_id: p.projeto_id, numero: p.numero }
}

export function criar_manipulador_memoria_episodio(deps: DepsMemoriaEpisodio): ManipuladorJob {
  return async (apoio) => {
    const { projeto_id, numero } = ler_parametros(apoio.parametros)
    const projeto = obter_projeto(deps.banco, projeto_id)
    const ep = deps.banco
      .prepare('SELECT numero, titulo, resumo FROM episodios WHERE projeto_id = ? AND numero = ?')
      .get(projeto_id, numero) as { numero: number; titulo: string; resumo: string } | undefined
    if (!projeto || !ep) {
      throw new ErroOperacional('Episódio não encontrado.', 'Atualize a lista de episódios.')
    }
    // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
    const modelo = modelo_do_sistema(deps.banco)
    const cenas = deps.banco
      .prepare('SELECT falante, texto_fala, descricao FROM cenas WHERE projeto_id = ? AND episodio = ? ORDER BY ordem')
      .all(projeto_id, numero) as unknown as CenaMemoria[]
    const prompt = montar_prompt_memoria({
      projeto: { titulo: projeto.titulo },
      episodio: ep,
      memorias_anteriores: memoria_ate(deps.banco, projeto_id, numero),
      cenas,
    })
    let valida: z.infer<typeof esquema_resposta_memoria> | null = null
    for (let tentativa = 0; tentativa < 2 && !valida; tentativa++) {
      const bruto = await chamar_ollama_json(deps.chat, pedido_das_fases(modelo, prompt), apoio.signal)
      const r = esquema_resposta_memoria.safeParse(bruto)
      if (r.success) valida = r.data
    }
    if (!valida) {
      throw new ErroOperacional('O modelo não devolveu uma memória válida.', 'Edite a memória do episódio à mão ou conclua de novo.')
    }
    deps.banco.prepare('UPDATE episodios SET memoria = ? WHERE projeto_id = ? AND numero = ?').run(valida.memoria, projeto_id, numero)
  }
}

// 1.6 · D5 · Memórias dos episódios concluídos com número < n, em ordem ("Episódio k: ..."), separadas
// por linha em branco. Acima de 8.000 caracteres as mais antigas saem primeiro; a do episódio n − 1
// nunca é cortada. Sem nenhuma, devolve ''.
export function memoria_ate(banco: DatabaseSync, projeto_id: string, n: number): string {
  const linhas = banco
    .prepare("SELECT numero, memoria FROM episodios WHERE projeto_id = ? AND numero < ? AND concluido_em IS NOT NULL AND memoria IS NOT NULL AND TRIM(memoria) <> '' ORDER BY numero")
    .all(projeto_id, n) as Array<{ numero: number; memoria: string }>
  const blocos = linhas.map((l) => `Episódio ${l.numero}: ${l.memoria.trim()}`)
  const juntar = (): string => blocos.join('\n\n')
  while (blocos.length > 1 && juntar().length > MEMORIA_ATE_MAXIMO) blocos.shift()
  return juntar()
}
