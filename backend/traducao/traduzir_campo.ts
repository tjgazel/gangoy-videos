// Tradução de um campo de prompt (visual/movimento) entre português e inglês, como job do Ollama.
// Lê o lado de origem gravado, traduz com o modelo do sistema e grava o lado de destino e o `sinc_*` do par.
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { Job } from '../fila/fila_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import type { FuncaoChatOllama } from '../roteiro/enredo'
import { traduzir } from './ingles'
import { hash_par } from './pares_traducao'
import { obter_projeto } from '../projetos/projetos'
import { listar_personagens } from '../personagens/personagens'

export type AlvoTraducao = 'cena' | 'personagem'
export type CampoTraducao = 'visual' | 'movimento'
export type DirecaoTraducao = 'pt_en' | 'en_pt'

export interface DepsTraduzirCampo {
  banco: DatabaseSync
  chat: FuncaoChatOllama
}

export interface ParametrosTraduzirCampo {
  projeto_id: string
  alvo: AlvoTraducao
  chave: string | number
  campo: CampoTraducao
  direcao: DirecaoTraducao
}

interface Lados { pt: string; en: string }

function colunas(p: ParametrosTraduzirCampo): { tabela: string; pt: string; en: string; sinc: string; onde: string } {
  if (p.alvo === 'personagem') {
    return { tabela: 'personagens', pt: 'descricao_visual', en: 'descricao_visual_en', sinc: 'sinc_visual', onde: 'id' }
  }
  return p.campo === 'movimento'
    ? { tabela: 'cenas', pt: 'prompt_movimento_pt', en: 'prompt_movimento', sinc: 'sinc_movimento', onde: 'ordem' }
    : { tabela: 'cenas', pt: 'prompt_visual_pt', en: 'prompt_visual', sinc: 'sinc_visual', onde: 'ordem' }
}

// Lados gravados do par, ou null se o item não existir.
export function ler_lados(banco: DatabaseSync, p: ParametrosTraduzirCampo): Lados | null {
  const c = colunas(p)
  const l = banco
    .prepare(`SELECT ${c.pt} AS pt, ${c.en} AS en FROM ${c.tabela} WHERE projeto_id = ? AND ${c.onde} = ?`)
    .get(p.projeto_id, p.chave) as { pt: string | null; en: string | null } | undefined
  return l ? { pt: l.pt ?? '', en: l.en ?? '' } : null
}

function ler_parametros(parametros: unknown): ParametrosTraduzirCampo {
  const p = parametros as Partial<ParametrosTraduzirCampo> | null
  if (
    !p || typeof p.projeto_id !== 'string' || !p.projeto_id ||
    (p.alvo !== 'cena' && p.alvo !== 'personagem') ||
    (typeof p.chave !== 'string' && typeof p.chave !== 'number') ||
    (p.campo !== 'visual' && p.campo !== 'movimento') ||
    (p.direcao !== 'pt_en' && p.direcao !== 'en_pt') ||
    (p.alvo === 'personagem' && p.campo !== 'visual')
  ) {
    throw new ErroOperacional('O job de tradução veio incompleto.', 'Peça a tradução de novo.')
  }
  return p as ParametrosTraduzirCampo
}

export function criar_manipulador_traduzir_campo(deps: DepsTraduzirCampo): ManipuladorJob {
  return async (apoio) => {
    const p = ler_parametros(apoio.parametros)
    const projeto = obter_projeto(deps.banco, p.projeto_id)
    const lados = projeto ? ler_lados(deps.banco, p) : null
    if (!projeto || !lados) {
      throw new ErroOperacional('Item não encontrado.', 'Atualize a lista e tente de novo.')
    }
    const origem = p.direcao === 'pt_en' ? lados.pt : lados.en
    if (!origem.trim()) {
      throw new ErroOperacional('O texto de origem está vazio.', 'Escreva o texto antes de traduzir.')
    }
    // modelo-padrao · D11 · O modelo do sistema, lido uma vez antes do primeiro pedido.
    const modelo = modelo_do_sistema(deps.banco)
    apoio.reportar(0, 'Traduzindo')
    const nomes = listar_personagens(deps.banco, p.projeto_id).map((x) => x.nome)
    const traducao = (await traduzir(deps.chat, modelo, origem, p.direcao, nomes, apoio.signal)).trim()
    const pt = p.direcao === 'pt_en' ? origem : traducao
    const en = p.direcao === 'pt_en' ? traducao : origem
    const c = colunas(p)
    const destino = p.direcao === 'pt_en' ? c.en : c.pt
    deps.banco
      .prepare(`UPDATE ${c.tabela} SET ${destino} = ?, ${c.sinc} = ? WHERE projeto_id = ? AND ${c.onde} = ?`)
      .run(traducao, hash_par(pt, en), p.projeto_id, p.chave)
    apoio.reportar(1, null)
  }
}

export function referencia_traducao(p: ParametrosTraduzirCampo): string {
  return `traducao:${p.projeto_id}:${p.alvo}:${p.chave}:${p.campo}`
}

export function enfileirar_traducao(executor: ExecutorJobs, p: ParametrosTraduzirCampo): Job {
  return executor.enfileirar({
    nome: 'traduzir_campo',
    prioridade: 'interativo',
    projeto_id: p.projeto_id,
    referencia: referencia_traducao(p),
    parametros: p,
  })
}
