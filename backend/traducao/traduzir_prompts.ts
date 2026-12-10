// Completa as traduções que faltam num projeto (projetos antigos): só preenche lados VAZIOS e
// grava o `sinc_*` apenas dos pares que ficaram completos por causa deste job.
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { Job } from '../fila/fila_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import type { FuncaoChatOllama } from '../roteiro/enredo'
import { parece_portugues, traduzir } from './ingles'
import { hash_par } from './pares_traducao'
import { obter_projeto } from '../projetos/projetos'
import { listar_personagens } from '../personagens/personagens'
import { ler_presentes, personagens_presentes } from '../midia/prompt_cena'

export interface DepsTraduzirPrompts {
  banco: DatabaseSync
  chat: FuncaoChatOllama
}

interface LinhaCena {
  ordem: number
  descricao: string | null
  prompt_visual: string | null
  prompt_visual_pt: string | null
  prompt_movimento: string | null
  prompt_movimento_pt: string | null
}

const vazio = (t: string | null | undefined): boolean => !t || !t.trim()

export function criar_manipulador_traduzir_prompts(deps: DepsTraduzirPrompts): ManipuladorJob {
  return async (apoio) => {
    const projeto_id = (apoio.parametros as { projeto_id?: unknown } | null)?.projeto_id
    if (typeof projeto_id !== 'string' || !projeto_id) {
      throw new ErroOperacional('O job de tradução veio incompleto.', 'Peça a tradução de novo.')
    }
    const projeto = obter_projeto(deps.banco, projeto_id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Atualize a lista de projetos.')
    // modelo-padrao · D11 · O modelo do sistema, lido uma vez antes do primeiro pedido.
    const modelo = modelo_do_sistema(deps.banco)
    const personagens = listar_personagens(deps.banco, projeto_id)
    const nomes = personagens.map((x) => x.nome)
    const cenas = deps.banco
      .prepare('SELECT ordem, descricao, prompt_visual, prompt_visual_pt, prompt_movimento, prompt_movimento_pt FROM cenas WHERE projeto_id = ? ORDER BY ordem')
      .all(projeto_id) as unknown as LinhaCena[]
    const tr = async (texto: string, direcao: 'pt_en' | 'en_pt'): Promise<string> =>
      (await traduzir(deps.chat, modelo, texto, direcao, nomes, apoio.signal)).trim()

    const total = personagens.length + cenas.length
    let feitos = 0
    apoio.reportar(0, 'Completando as traduções')
    for (const p of personagens) {
      if (!vazio(p.descricao_visual) && vazio(p.descricao_visual_en)) {
        const en = await tr(p.descricao_visual, 'pt_en')
        deps.banco
          .prepare('UPDATE personagens SET descricao_visual_en = ?, sinc_visual = ? WHERE projeto_id = ? AND id = ?')
          .run(en, hash_par(p.descricao_visual, en), projeto_id, p.id)
      }
      apoio.reportar(++feitos / total, null)
    }
    for (const c of cenas) {
      let visual_en = c.prompt_visual ?? ''
      let visual_pt = c.prompt_visual_pt ?? ''
      let mudou_visual = false
      if (vazio(visual_en) && !vazio(c.descricao)) {
        visual_en = await tr(c.descricao as string, 'pt_en')
        mudou_visual = true
      }
      if (!vazio(visual_en) && vazio(visual_pt)) {
        visual_pt = await tr(visual_en, 'en_pt')
        mudou_visual = true
      }
      if (mudou_visual && !vazio(visual_en) && !vazio(visual_pt)) {
        deps.banco
          .prepare('UPDATE cenas SET prompt_visual = ?, prompt_visual_pt = ?, sinc_visual = ? WHERE projeto_id = ? AND ordem = ?')
          .run(visual_en, visual_pt, hash_par(visual_pt, visual_en), projeto_id, c.ordem)
      }
      if (!vazio(c.prompt_movimento) && vazio(c.prompt_movimento_pt)) {
        const mov_pt = await tr(c.prompt_movimento as string, 'en_pt')
        deps.banco
          .prepare('UPDATE cenas SET prompt_movimento_pt = ?, sinc_movimento = ? WHERE projeto_id = ? AND ordem = ?')
          .run(mov_pt, hash_par(mov_pt, c.prompt_movimento as string), projeto_id, c.ordem)
      }
      apoio.reportar(++feitos / total, null)
    }
    apoio.reportar(1, null)
  }
}

export function enfileirar_traducao_projeto(executor: ExecutorJobs, projeto_id: string): Job {
  return executor.enfileirar({
    nome: 'traduzir_prompts',
    prioridade: 'interativo',
    projeto_id,
    referencia: `traducao:${projeto_id}`,
    parametros: { projeto_id },
  })
}

// tarefa 1.9 · O que falta em inglês para a cena ir ao ComfyUI: null se está tudo certo; senão uma
// descrição curta. Confere o `prompt_visual` da cena, a ficha em inglês dos personagens presentes
// (só os que têm ficha em português) e, com `com_movimento`, o `prompt_movimento` não vazio.
export function pendencia_ingles(
  banco: DatabaseSync,
  projeto_id: string,
  ordem: number,
  com_movimento = false,
): string | null {
  const c = banco
    .prepare('SELECT descricao, prompt_visual, prompt_movimento, texto_fala, falante, presentes FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto_id, ordem) as
    | { descricao: string | null; prompt_visual: string | null; prompt_movimento: string | null; texto_fala: string | null; falante: string | null; presentes: string | null }
    | undefined
  if (!c) return null
  const personagens = listar_personagens(banco, projeto_id)
  const nomes = personagens.map((p) => p.nome)
  const visual = c.prompt_visual ?? ''
  if (vazio(visual)) return `cena ${ordem}: prompt em inglês vazio`
  if (parece_portugues(visual, nomes)) return `cena ${ordem}: prompt visual parece português`
  const presentes = personagens_presentes(
    { projeto_id, ordem, descricao: c.descricao ?? '', seed: null, texto_fala: c.texto_fala, falante: c.falante, presentes: ler_presentes(c.presentes) },
    personagens,
  )
  for (const p of presentes) {
    if (vazio(p.descricao_visual)) continue
    if (vazio(p.descricao_visual_en)) return `${p.nome}: ficha em inglês vazia`
    if (parece_portugues(p.descricao_visual_en as string, nomes)) return `${p.nome}: ficha em inglês parece português`
  }
  if (com_movimento && !vazio(c.prompt_movimento) && parece_portugues(c.prompt_movimento as string, nomes)) {
    return `cena ${ordem}: prompt de movimento parece português`
  }
  return null
}

export function exigir_ingles(banco: DatabaseSync, projeto_id: string, ordem: number, com_movimento = false): void {
  const pendencia = pendencia_ingles(banco, projeto_id, ordem, com_movimento)
  if (pendencia === null) return
  throw new ErroOperacional(
    `Preencha o prompt em inglês: ${pendencia}.`,
    'Use "Completar as traduções" ou os botões de tradução da cena.',
    409,
    { codigo: 'prompt_sem_ingles' },
  )
}
