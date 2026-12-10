// resumo-fiel-documento · 2.3 · Job `extrair_fatos`: lê o recorte do documento em lotes de páginas
// inteiras (até CARACTERES_POR_LOTE), leva o resumo acumulado e o elenco de um lote ao outro e pede os
// fatos de cada lote ao Ollama. Resposta recusada leva a UMA nova tentativa. Nada é gravado antes do
// fim: só depois do último lote os fatos vão ao banco, na ordem, com `gravar_fatos` (que remarca pelo
// nível). Cancelamento ou erro deixam a lista anterior igual. Personagens novos só entram no prompt.
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import {
  CARACTERES_POR_LOTE,
  RESUMO_ACUMULADO_MAXIMO,
  chamar_ollama_json,
  chave_nome,
  ler_documento_historia,
  ler_paginas_do_recorte,
  pedido_das_fases,
  type FuncaoChatOllama,
} from '../roteiro/enredo'
import type { PaginaDocumento } from './documento'
import {
  montar_prompt_fatos,
  prompt_nova_tentativa_fatos,
  validar_lote_fatos,
  type LoteFatos,
  type PaginaFatos,
} from './extracao_fatos'
import { gravar_fatos, type FatoNovo } from './fatos_documento'
import { obter_projeto } from '../projetos/projetos'
import { listar_personagens, so_personagens } from '../personagens/personagens'

export interface DepsJobExtrairFatos {
  banco: DatabaseSync
  chat: FuncaoChatOllama
}

export interface ParametrosExtrairFatos {
  projeto_id: string
  instrucao?: string
}

function ler_projeto_id(parametros: unknown): string {
  const projeto_id = (parametros as Partial<ParametrosExtrairFatos> | null)?.projeto_id
  if (typeof projeto_id !== 'string' || !projeto_id) {
    throw new ErroOperacional('O job de extrair fatos não indicou o projeto.', 'Extraia os fatos de novo pela etapa Roteiro.')
  }
  return projeto_id
}

function ler_instrucao(parametros: unknown): string | undefined {
  const instrucao = (parametros as Partial<ParametrosExtrairFatos> | null)?.instrucao
  return typeof instrucao === 'string' && instrucao.trim() !== '' ? instrucao : undefined
}

// Cada página vira {pagina, paragrafos}, com os parágrafos separados por linha em branco.
export function paginas_em_paragrafos(paginas: PaginaDocumento[]): Array<PaginaFatos & { tamanho: number }> {
  return paginas
    .map((p) => {
      const paragrafos = p.texto.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((t) => t.trim()).filter((t) => t !== '')
      return { pagina: p.numero, paragrafos, tamanho: paragrafos.reduce((s, t) => s + t.length, 0) }
    })
    .filter((p) => p.paragrafos.length > 0)
}

// Junta páginas inteiras seguidas até CARACTERES_POR_LOTE (pelo menos uma página por lote).
export function dividir_paginas_em_lotes<T extends { tamanho: number }>(paginas: T[], limite = CARACTERES_POR_LOTE): T[][] {
  const lotes: T[][] = []
  let atual: T[] = []
  let soma = 0
  for (const p of paginas) {
    if (atual.length > 0 && soma + p.tamanho > limite) {
      lotes.push(atual)
      atual = []
      soma = 0
    }
    atual.push(p)
    soma += p.tamanho
  }
  if (atual.length > 0) lotes.push(atual)
  return lotes
}

export function criar_manipulador_extrair_fatos(deps: DepsJobExtrairFatos): ManipuladorJob {
  return async ({ parametros, reportar, signal }) => {
    const projeto_id = ler_projeto_id(parametros)
    const instrucao = ler_instrucao(parametros)
    const projeto = obter_projeto(deps.banco, projeto_id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.')
    const documento = ler_documento_historia(deps.banco, projeto_id)
    if (documento === null) {
      throw new ErroOperacional(
        'O projeto não tem documento para extrair os fatos.',
        'Envie o documento da história na etapa Ideia e tente de novo.',
      )
    }

    // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
    const modelo = modelo_do_sistema(deps.banco)
    const cadastrados = so_personagens(listar_personagens(deps.banco, projeto_id))
    const lotes = dividir_paginas_em_lotes(paginas_em_paragrafos(ler_paginas_do_recorte(deps.banco, projeto_id, documento)))
    const dados_projeto = { titulo: projeto.titulo, descricao: projeto.descricao }
    const devolvidos: LoteFatos['personagens'] = []
    const fatos: FatoNovo[] = []
    let resumo = ''
    for (let k = 0; k < lotes.length; k++) {
      reportar(5 + Math.round((90 * k) / lotes.length), `Extraindo os fatos: parte ${k + 1} de ${lotes.length}`)
      const numeros = lotes[k].map((p) => p.pagina)
      const conhecidos = new Set(cadastrados.map((p) => chave_nome(p.nome)))
      const vistos = new Set<string>()
      const elenco = [...cadastrados, ...devolvidos.filter((p) => !conhecidos.has(chave_nome(p.nome)))]
        .filter((p) => {
          const chave = chave_nome(p.nome)
          if (vistos.has(chave)) return false
          vistos.add(chave)
          return true
        })
        .map((p) => ({ nome: p.nome, descricao_visual: p.descricao_visual }))
      const prompt = montar_prompt_fatos(
        dados_projeto, elenco, resumo, lotes[k].map((p) => ({ pagina: p.pagina, paragrafos: p.paragrafos })), instrucao,
      )
      let validacao = validar_lote_fatos(
        await chamar_ollama_json(deps.chat, pedido_das_fases(modelo, prompt), signal), numeros,
      )
      if ('erros' in validacao) {
        const prompt_novo = prompt_nova_tentativa_fatos(prompt, validacao.erros)
        validacao = validar_lote_fatos(
          await chamar_ollama_json(deps.chat, pedido_das_fases(modelo, prompt_novo), signal), numeros,
        )
        if ('erros' in validacao) {
          throw new ErroOperacional(
            `Resposta do Ollama não passou na validação na parte ${k + 1} de ${lotes.length} do documento (${validacao.erros.join('; ')}).`,
            'Extraia os fatos de novo ou use um modelo maior, que siga o formato e as páginas pedidas.',
          )
        }
      }
      const lote = validacao.valor
      resumo = lote.resumo.slice(0, RESUMO_ACUMULADO_MAXIMO).trim()
      devolvidos.push(...lote.personagens)
      for (const f of lote.fatos) {
        fatos.push({ texto: f.texto, pagina: f.pagina, importancia: f.importancia, personagens: f.personagens })
      }
    }

    if (signal.aborted) {
      throw new ErroOperacional('A extração dos fatos foi cancelada.', 'Extraia os fatos de novo quando quiser.')
    }
    reportar(97, 'Gravando os fatos')
    gravar_fatos(deps.banco, projeto_id, fatos)
  }
}
