// pacote-publicacao · 3.2 · Grava direto no banco um pacote aprovado para o episódio, para os testes que geram cenas
// (a escrita de cenas só roda com o pacote aprovado). O episódio precisa existir.
import type { DatabaseSync } from 'node:sqlite'

export interface CamposPacoteDeTeste {
  titulo?: string
  promessa?: string
}

export function aprovar_pacote_de_teste(banco: DatabaseSync, projeto_id: string, numero: number, campos: CamposPacoteDeTeste = {}): void {
  const titulo = campos.titulo ?? `Título aprovado ${numero}`
  const agora = Date.now()
  banco.prepare(`
    INSERT OR REPLACE INTO pacotes (projeto_id, numero, titulos, titulo, promessa, capa_conceito, capa_texto, aprovado_em, criado_em, atualizado_em)
    VALUES (?, ?, ?, ?, ?, 'Conceito', 'TEXTO', ?, ?, ?)
  `).run(projeto_id, numero, JSON.stringify([titulo]), titulo, campos.promessa ?? `Promessa do episódio ${numero}`, agora, agora, agora)
}

/** Aprova o pacote de todos os episódios do projeto que existem agora. */
export function aprovar_pacotes_de_teste(banco: DatabaseSync, projeto_id: string): void {
  const linhas = banco.prepare('SELECT numero FROM episodios WHERE projeto_id = ?').all(projeto_id) as Array<{ numero: number }>
  for (const { numero } of linhas) aprovar_pacote_de_teste(banco, projeto_id, numero)
}

/** Grava um pacote em rascunho (sem título nem aprovação). */
export function rascunho_de_pacote_de_teste(banco: DatabaseSync, projeto_id: string, numero: number): void {
  const agora = Date.now()
  banco.prepare(`INSERT OR REPLACE INTO pacotes (projeto_id, numero, promessa, criado_em, atualizado_em) VALUES (?, ?, 'Promessa', ?, ?)`)
    .run(projeto_id, numero, agora, agora)
}
