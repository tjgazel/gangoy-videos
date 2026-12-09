// resumo-fiel-documento · 2.1 · D2/D4/D10 · Fatos extraídos do recorte (modo resumo): lista,
// regravação que preserva os travados, marcação pelo nível, estimativa, juntar e salvar a lista.
// Travado = o `episodio` do fato tem cenas (calculado com EXISTS, sem coluna própria). Só SQL.
import type { DatabaseSync } from 'node:sqlite'
import type { PaginaDocumento } from './documento'
import { ErroOperacional } from '../nucleo/erros'

export type Importancia = 'essencial' | 'relevante' | 'detalhe'
export type NivelResumo = 'essencial' | 'equilibrado' | 'detalhado'

export interface Fato {
  id: string
  ordem: number
  texto: string
  pagina: number
  importancia: Importancia
  personagens: string[]
  selecionado: boolean
  episodio: number | null
  travado: boolean
}

export interface FatoNovo {
  texto: string
  pagina: number
  importancia: Importancia
  personagens: string[]
}

export const SEGUNDOS_POR_FATO = 25

const PESO: Record<Importancia, number> = { essencial: 3, relevante: 2, detalhe: 1 }

const NIVEIS: Record<NivelResumo, Importancia[]> = {
  essencial: ['essencial'],
  equilibrado: ['essencial', 'relevante'],
  detalhado: ['essencial', 'relevante', 'detalhe'],
}

const EXPR_TRAVADO =
  'CASE WHEN f.episodio IS NOT NULL AND EXISTS (SELECT 1 FROM cenas c WHERE c.projeto_id = f.projeto_id AND c.episodio = f.episodio) THEN 1 ELSE 0 END'

interface LinhaFato {
  id: string
  ordem: number
  texto: string
  pagina: number
  importancia: Importancia
  personagens: string
  selecionado: number
  episodio: number | null
  travado: number
}

function ler_personagens(json: string): string[] {
  try {
    const v = JSON.parse(json) as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function listar_fatos(banco: DatabaseSync, projeto_id: string): Fato[] {
  const linhas = banco
    .prepare(
      `SELECT f.id, f.ordem, f.texto, f.pagina, f.importancia, f.personagens, f.selecionado, f.episodio, ${EXPR_TRAVADO} AS travado
       FROM fatos_documento f WHERE f.projeto_id = ? ORDER BY f.ordem, f.id`,
    )
    .all(projeto_id) as unknown as LinhaFato[]
  return linhas.map((l) => ({
    id: l.id,
    ordem: l.ordem,
    texto: l.texto,
    pagina: l.pagina,
    importancia: l.importancia,
    personagens: ler_personagens(l.personagens),
    selecionado: l.selecionado === 1,
    episodio: l.episodio,
    travado: l.travado === 1,
  }))
}

function em_transacao<T>(banco: DatabaseSync, fn: () => T): T {
  banco.exec('BEGIN')
  try {
    const r = fn()
    banco.exec('COMMIT')
    return r
  } catch (e) {
    banco.exec('ROLLBACK')
    throw e
  }
}

function nivel_do_projeto(banco: DatabaseSync, projeto_id: string): NivelResumo {
  const linha = banco.prepare('SELECT nivel_resumo FROM projetos WHERE id = ?').get(projeto_id) as
    | { nivel_resumo: NivelResumo }
    | undefined
  return linha?.nivel_resumo ?? 'equilibrado'
}

// Remarca só os fatos não travados: marcado = a importância está no nível.
export function marcar_pelo_nivel(banco: DatabaseSync, projeto_id: string, nivel?: NivelResumo): void {
  const importancias = NIVEIS[nivel ?? nivel_do_projeto(banco, projeto_id)]
  const lista = importancias.map(() => '?').join(', ')
  banco
    .prepare(
      `UPDATE fatos_documento AS f SET selecionado = CASE WHEN f.importancia IN (${lista}) THEN 1 ELSE 0 END
       WHERE f.projeto_id = ? AND ${EXPR_TRAVADO} = 0`,
    )
    .run(...importancias, projeto_id)
}

// Apaga os não travados, insere os novos depois do último travado e remarca pelo nível do projeto.
export function gravar_fatos(banco: DatabaseSync, projeto_id: string, novos: FatoNovo[]): void {
  em_transacao(banco, () => {
    banco.prepare(`DELETE FROM fatos_documento AS f WHERE f.projeto_id = ? AND ${EXPR_TRAVADO} = 0`).run(projeto_id)
    const maior = banco
      .prepare('SELECT coalesce(max(ordem), 0) AS m FROM fatos_documento WHERE projeto_id = ?')
      .get(projeto_id) as { m: number }
    const inserir = banco.prepare(
      'INSERT INTO fatos_documento (id, projeto_id, ordem, texto, pagina, importancia, personagens, selecionado, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL)',
    )
    novos.forEach((n, i) => {
      inserir.run(crypto.randomUUID(), projeto_id, maior.m + i + 1, n.texto, n.pagina, n.importancia, JSON.stringify(n.personagens ?? []))
    })
    marcar_pelo_nivel(banco, projeto_id)
  })
}

export function estimar(
  banco: DatabaseSync,
  projeto_id: string,
): { fatos: number; minutos: number; episodios: number; fatos_por_episodio: number } {
  const { n } = banco
    .prepare('SELECT count(*) AS n FROM fatos_documento WHERE projeto_id = ? AND selecionado = 1')
    .get(projeto_id) as { n: number }
  const linha = banco.prepare('SELECT max_min_episodio FROM projetos WHERE id = ?').get(projeto_id) as
    | { max_min_episodio: number }
    | undefined
  const max_min = linha?.max_min_episodio ?? 5
  const fatos_por_episodio = Math.max(1, Math.floor((max_min * 60) / SEGUNDOS_POR_FATO))
  return {
    fatos: n,
    minutos: (n * SEGUNDOS_POR_FATO) / 60,
    episodios: n === 0 ? 0 : Math.ceil(n / fatos_por_episodio),
    fatos_por_episodio,
  }
}

function renumerar(banco: DatabaseSync, ids: string[]): void {
  const atualizar = banco.prepare('UPDATE fatos_documento SET ordem = ? WHERE id = ?')
  ids.forEach((id, i) => atualizar.run(i + 1, id))
}

// Junta dois fatos vizinhos no lugar do primeiro (pela ordem); o segundo some e a ordem é refeita.
export function juntar_fatos(banco: DatabaseSync, projeto_id: string, id_a: string, id_b: string): void {
  const fatos = listar_fatos(banco, projeto_id)
  const ia = fatos.findIndex((f) => f.id === id_a)
  const ib = fatos.findIndex((f) => f.id === id_b)
  if (ia < 0 || ib < 0 || ia === ib) {
    throw new ErroOperacional('Fato não encontrado.', 'Atualize a lista de fatos e tente de novo.', 400)
  }
  if (Math.abs(ia - ib) !== 1) {
    throw new ErroOperacional('Só dá para juntar fatos vizinhos.', 'Escolha dois fatos em sequência.', 400)
  }
  const primeiro = fatos[Math.min(ia, ib)]
  const segundo = fatos[Math.max(ia, ib)]
  if (primeiro.travado || segundo.travado) {
    throw new ErroOperacional('Fato travado: o episódio dele já tem cenas.', 'Junte só fatos de episódios sem cenas.', 409)
  }
  const importancia = PESO[segundo.importancia] > PESO[primeiro.importancia] ? segundo.importancia : primeiro.importancia
  const personagens = [...new Set([...primeiro.personagens, ...segundo.personagens])]
  em_transacao(banco, () => {
    banco
      .prepare('UPDATE fatos_documento SET texto = ?, importancia = ?, personagens = ?, selecionado = ? WHERE id = ?')
      .run(
        `${primeiro.texto} ${segundo.texto}`,
        importancia,
        JSON.stringify(personagens),
        primeiro.selecionado || segundo.selecionado ? 1 : 0,
        primeiro.id,
      )
    banco.prepare('DELETE FROM fatos_documento WHERE id = ?').run(segundo.id)
    renumerar(banco, fatos.filter((f) => f.id !== segundo.id).map((f) => f.id))
  })
}

// A lista dada é a nova ordem completa. Travados não mudam de seleção nem de posição.
export function salvar_lista(banco: DatabaseSync, projeto_id: string, itens: Array<{ id: string; selecionado: boolean }>): void {
  const fatos = listar_fatos(banco, projeto_id)
  const atuais = new Set(fatos.map((f) => f.id))
  const dados = new Set(itens.map((i) => i.id))
  if (dados.size !== itens.length || dados.size !== atuais.size || [...dados].some((id) => !atuais.has(id))) {
    throw new ErroOperacional('A lista de fatos não confere com a do projeto.', 'Atualize a lista e tente de novo.', 400)
  }
  fatos.forEach((f, i) => {
    if (!f.travado) return
    const novo = itens[i]
    if (novo.id !== f.id || novo.selecionado !== f.selecionado) {
      throw new ErroOperacional(
        'Fato travado: o episódio dele já tem cenas.',
        'Não mude a seleção nem a posição dos fatos travados.',
        409,
      )
    }
  })
  em_transacao(banco, () => {
    const atualizar = banco.prepare('UPDATE fatos_documento SET ordem = ?, selecionado = ? WHERE id = ? AND projeto_id = ?')
    itens.forEach((it, i) => atualizar.run(i + 1, it.selecionado ? 1 : 0, it.id, projeto_id))
  })
}

// resumo-fiel-documento · 3.1 · Divisão pura: episódios → blocos (até FATOS_POR_BLOCO) → fatos, na ordem.
export const FATOS_POR_BLOCO = 4

function em_grupos<T>(itens: T[], tamanho: number): T[][] {
  const grupos: T[][] = []
  for (let i = 0; i < itens.length; i += tamanho) grupos.push(itens.slice(i, i + tamanho))
  return grupos
}

export function dividir_fatos_em_episodios<T>(fatos: T[], fatos_por_episodio: number): T[][][] {
  const por_episodio = Math.max(1, Math.floor(fatos_por_episodio) || 1)
  return em_grupos(fatos, por_episodio).map((episodio) => em_grupos(episodio, FATOS_POR_BLOCO))
}

// Texto das páginas com número entre `de` e `ate` (inclusive), na ordem, separadas por linha em branco.
export function texto_das_paginas(paginas: PaginaDocumento[], de: number, ate: number): string {
  return paginas
    .filter((p) => p.numero >= de && p.numero <= ate)
    .map((p) => p.texto)
    .join('\n\n')
}

// Menor e maior página dos fatos (null se não houver fatos).
export function paginas_dos_fatos(fatos: Array<{ pagina: number }>): { inicio: number; fim: number } | null {
  if (fatos.length === 0) return null
  const paginas = fatos.map((f) => f.pagina)
  return { inicio: Math.min(...paginas), fim: Math.max(...paginas) }
}

// resumo-fiel-documento · 3.2 · D9 · Maior episódio com cenas (0 se nenhum): até ele, nada muda.
export function ultimo_episodio_com_cenas(banco: DatabaseSync, projeto_id: string): number {
  const linha = banco
    .prepare('SELECT coalesce(max(episodio), 0) AS k FROM cenas WHERE projeto_id = ?')
    .get(projeto_id) as { k: number }
  return linha.k
}

// D9 · Dentro da transação de quem chama: os fatos não travados (ou de episódio > k) voltam a
// `episodio = NULL` e os distribuídos recebem o número do seu episódio.
export function redistribuir_fatos(
  banco: DatabaseSync,
  projeto_id: string,
  k: number,
  distribuicao: Array<{ numero: number; ids: string[] }>,
): void {
  banco
    .prepare(`UPDATE fatos_documento AS f SET episodio = NULL WHERE f.projeto_id = ? AND (f.episodio > ? OR ${EXPR_TRAVADO} = 0)`)
    .run(projeto_id, k)
  const atualizar = banco.prepare('UPDATE fatos_documento SET episodio = ? WHERE id = ? AND projeto_id = ?')
  for (const e of distribuicao) for (const id of e.ids) atualizar.run(e.numero, id, projeto_id)
}
