// episodio-concluido-e-continuacao · 1.8 · D6 · Replanejar só o que não foi gerado.
// O job `replanejar_plano` pede ao modelo do sistema novos episódios depois do último com cenas (k) e,
// numa transação, troca os episódios > k pela lista devolvida. Não mexe na aprovação do plano, nas
// cenas nem nos episódios 1..k. Lista acima de 20 − k itens é CORTADA (não recusada).
import { z } from 'zod'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { chamar_ollama_json, EPISODIOS_MAXIMO, ler_max_min_episodio, num_momentos, pedido_das_fases, type FuncaoChatOllama } from './enredo'
import { memoria_ate } from './memoria_episodio'
import { obter_projeto } from '../projetos/projetos'

export interface DepsReplanejarPlano {
  banco: DatabaseSync
  chat: FuncaoChatOllama
}

const esquema_item = z.object({
  titulo: z.string().trim().min(1),
  resumo: z.string().trim().min(1),
  momentos: z.array(z.string().trim().min(1)).min(2).max(8),
})

export const esquema_resposta_replano = z.object({
  ok: z.literal(true),
  episodios: z.array(esquema_item).min(1),
})

export interface EntradaPromptReplano {
  projeto: { titulo: string; descricao: string; enredo: string | null }
  memoria: string
  restante: Array<{ numero: number; titulo: string; resumo: string; momentos: string[] }>
  instrucao?: string
  max_min_episodio: number
  limite: number
}

export function montar_prompt_replano(e: EntradaPromptReplano): string {
  const minutos = e.max_min_episodio === 1 ? '1 minuto' : `${e.max_min_episodio} minutos`
  const restante = e.restante.length > 0
    ? e.restante.map((r) => `Episódio ${r.numero} ("${r.titulo}"): ${r.resumo} Momentos: ${r.momentos.join(' | ')}`).join('\n')
    : '(nenhum episódio restante)'
  const linhas = [
    'Você é um roteirista de vídeos animados. Replaneje os próximos episódios de uma história em andamento, em português do Brasil.',
    '',
    `Projeto: "${e.projeto.titulo}"`,
    `Ideia: ${e.projeto.descricao || '(não fornecida)'}`,
    `Enredo geral: ${e.projeto.enredo?.trim() || '(não fornecido)'}`,
    '',
    'Memória dos episódios já concluídos (não os repita; continue a partir deles):',
    e.memoria.trim() !== '' ? e.memoria : '(nenhuma)',
    '',
    'Plano atual dos episódios que ainda não foram gerados (será substituído):',
    restante,
  ]
  const ajuste = e.instrucao?.trim() ?? ''
  linhas.push(
    '',
    `Escreva o novo plano dos próximos episódios: de 1 a ${e.limite} episódios, cada um com cerca de ${minutos} (±1 min) de duração, ` +
      `e com cerca de ${num_momentos(e.max_min_episodio)} momentos (frases curtas, na ordem, de 2 a 8 por episódio).`,
  )
  // O pedido do usuário vem por último e tem prioridade (ex.: a quantidade de episódios): o modelo local
  // tende a seguir a regra genérica de faixa quando a instrução fica no meio do prompt.
  if (ajuste !== '') {
    linhas.push(
      '',
      `Instrução do usuário (tem prioridade sobre as regras acima; siga-a à risca, inclusive a quantidade de episódios, se ela disser): ${ajuste}`,
    )
  }
  linhas.push(
    'Responda somente com JSON, sem markdown: {"ok": true, "episodios": [{"titulo": "...", "resumo": "...", "momentos": ["...", "..."]}]}',
  )
  return linhas.join('\n')
}

function ler_parametros(parametros: unknown): { projeto_id: string; instrucao?: string } {
  const p = parametros as { projeto_id?: unknown; instrucao?: unknown } | null
  if (!p || typeof p.projeto_id !== 'string' || !p.projeto_id) {
    throw new ErroOperacional('O job de replanejamento não indicou o projeto.', 'Replaneje de novo pela etapa Roteiro.')
  }
  return { projeto_id: p.projeto_id, instrucao: typeof p.instrucao === 'string' && p.instrucao.trim() !== '' ? p.instrucao.trim() : undefined }
}

function ler_k(banco: DatabaseSync, projeto_id: string): number {
  return (banco.prepare('SELECT COALESCE(MAX(episodio), 0) AS k FROM cenas WHERE projeto_id = ?').get(projeto_id) as { k: number }).k
}

export function criar_manipulador_replanejar_plano(deps: DepsReplanejarPlano): ManipuladorJob {
  return async (apoio) => {
    const { projeto_id, instrucao } = ler_parametros(apoio.parametros)
    const { banco } = deps
    const projeto = obter_projeto(banco, projeto_id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Atualize a lista de projetos.')
    const k = ler_k(banco, projeto_id)
    if (k === 0) throw new ErroOperacional('Nenhum episódio foi gerado ainda.', 'Use "Gerar o plano de novo".')
    const limite = EPISODIOS_MAXIMO - k
    if (limite < 1) throw new ErroOperacional(`O plano já tem ${EPISODIOS_MAXIMO} episódios gerados.`, 'Não há espaço para novos episódios.')
    const restante = (banco
      .prepare('SELECT numero, titulo, resumo, blocos FROM episodios WHERE projeto_id = ? AND numero > ? ORDER BY numero')
      .all(projeto_id, k) as Array<{ numero: number; titulo: string; resumo: string; blocos: string | null }>).map((l) => {
      let momentos: string[] = []
      try {
        const b: unknown = JSON.parse(l.blocos ?? '[]')
        if (Array.isArray(b)) momentos = b.map(String)
      } catch {
        // blocos inválidos: segue sem momentos
      }
      return { numero: l.numero, titulo: l.titulo, resumo: l.resumo, momentos }
    })
    // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
    const modelo = modelo_do_sistema(banco)
    const prompt = montar_prompt_replano({
      projeto: { titulo: projeto.titulo, descricao: projeto.descricao, enredo: projeto.enredo },
      memoria: memoria_ate(banco, projeto_id, k + 1),
      restante,
      instrucao,
      max_min_episodio: ler_max_min_episodio(banco, projeto_id),
      limite,
    })
    let valida: z.infer<typeof esquema_resposta_replano> | null = null
    for (let tentativa = 0; tentativa < 2 && !valida; tentativa++) {
      apoio.reportar(10 + tentativa * 40, 'Replanejando os próximos episódios')
      const r = esquema_resposta_replano.safeParse(await chamar_ollama_json(deps.chat, pedido_das_fases(modelo, prompt), apoio.signal))
      if (r.success) valida = r.data
    }
    if (!valida) {
      throw new ErroOperacional('O modelo não devolveu um plano válido.', 'Replaneje de novo; cada episódio precisa de título, resumo e de 2 a 8 momentos.')
    }
    const novos = valida.episodios.slice(0, limite)
    banco.exec('BEGIN')
    try {
      banco.prepare('DELETE FROM episodios WHERE projeto_id = ? AND numero > ?').run(projeto_id, k)
      const inserir = banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos) VALUES (?, ?, ?, ?, ?)')
      novos.forEach((e, i) => inserir.run(projeto_id, k + i + 1, e.titulo, e.resumo, JSON.stringify(e.momentos)))
      banco.prepare('UPDATE projetos SET atualizado_em = ? WHERE id = ?').run(Date.now(), projeto_id)
      banco.exec('COMMIT')
    } catch (erro) {
      banco.exec('ROLLBACK')
      throw erro
    }
  }
}
