// F0 · T-1 · Banco SQLite via node:sqlite (nativo do Node 22, sem dependência).
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { config_padrao } from './config'

export interface OpcoesBanco {
  dir_migrations?: string
  log?: (mensagem: string) => void
}

// Abre (criando o diretório e a tabela de config, se preciso), aplica as
// migrações e devolve a conexão. Se a abertura falhar, fecha a conexão antes de propagar.
export function abrir_banco(caminho_sqlite: string, opcoes: OpcoesBanco = {}): DatabaseSync {
  mkdirSync(path.dirname(caminho_sqlite), { recursive: true })
  const banco = new DatabaseSync(caminho_sqlite)
  try {
    // D11: sem FK durante as migrations (permite recriar tabela); liga depois da limpeza.
    banco.exec('PRAGMA foreign_keys = OFF;')
    banco.exec('PRAGMA journal_mode = WAL;')
    banco.exec(
      'CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY NOT NULL, valor TEXT NOT NULL);',
    )
    aplicar_migracoes(banco, opcoes.dir_migrations)
    limpar_orfaos(banco, opcoes.log ?? ((m) => console.log(m)))
    banco.exec('PRAGMA foreign_keys = ON;')
    return banco
  } catch (erro) {
    banco.close()
    throw erro
  }
}

// F0 · T-9 · Padrão de migrações (adiado da T-7): aplica os .sql do diretório de migrations
// (padrão do Config) em ordem lexicográfica, registram os aplicados (idempotente).
// endurecer-app · 2.1 (D11): cada arquivo roda em BEGIN/COMMIT junto com o seu registro;
// erro faz ROLLBACK e lança com o nome do arquivo.
export function aplicar_migracoes(banco: DatabaseSync, dir_migrations?: string): number {
  const diretorio = dir_migrations ?? config_padrao().dir_migrations
  if (!existsSync(diretorio)) return 0
  banco.exec('CREATE TABLE IF NOT EXISTS migrations (nome TEXT PRIMARY KEY, aplicada_em TEXT NOT NULL);')
  let aplicadas = 0
  const nomes = readdirSync(diretorio)
    .filter((nome) => nome.toLowerCase().endsWith('.sql'))
    .sort()
  for (const nome of nomes) {
    const ja_aplicada = banco.prepare('SELECT nome FROM migrations WHERE nome = ?').get(nome)
    if (ja_aplicada) continue
    const sql = readFileSync(path.join(diretorio, nome), 'utf8')
    // episodios-e-documento · 1.1 (D4): a marca na 1ª linha desliga as chaves fora da transação (o
    // PRAGMA não vale dentro dela) e confere `foreign_key_check` antes do COMMIT.
    const sem_fk = /^﻿?\s*--\s*gangoy:sem-fk\b/.test(sql.split('\n', 1)[0] ?? '')
    const fk_antes = sem_fk
      ? Number((banco.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number | bigint }).foreign_keys)
      : 0
    if (sem_fk) banco.exec('PRAGMA foreign_keys = OFF;')
    try {
      banco.exec('BEGIN')
      try {
        banco.exec(sql)
        if (sem_fk) {
          const violacoes = banco.prepare('PRAGMA foreign_key_check').all() as { table: string }[]
          if (violacoes.length > 0) {
            const tabelas = [...new Set(violacoes.map((v) => v.table))].join(', ')
            throw new Error(`violação de chave estrangeira em ${tabelas}`)
          }
        }
        banco
          .prepare('INSERT INTO migrations (nome, aplicada_em) VALUES (?, ?)')
          .run(nome, new Date().toISOString())
        banco.exec('COMMIT')
      } catch (erro) {
        try {
          banco.exec('ROLLBACK')
        } catch {
          // a transação já pode ter sido encerrada pelo próprio SQLite
        }
        const motivo = erro instanceof Error ? erro.message : String(erro)
        throw new Error(`Falha ao aplicar a migration ${nome}: ${motivo}`)
      }
    } finally {
      // Religa só se estavam ligadas antes (o abrir_banco as mantém desligadas durante as migrations).
      if (sem_fk && fk_antes === 1) banco.exec('PRAGMA foreign_keys = ON;')
    }
    aplicadas += 1
  }
  return aplicadas
}

// endurecer-app · 2.2 (D11): apaga linhas órfãs de tabelas cuja FK tem ON DELETE CASCADE (o cascade
// as teria apagado) e registra a contagem; violação em FK sem cascade interrompe a abertura.
export function limpar_orfaos(banco: DatabaseSync, log: (mensagem: string) => void): number {
  const violacoes = banco.prepare('PRAGMA foreign_key_check').all() as {
    table: string
    rowid: number | bigint | null
    parent: string
    fkid: number | bigint
  }[]
  const a_apagar: { tabela: string; rowid: number | bigint }[] = []
  const sem_cascade: string[] = []
  for (const v of violacoes) {
    const fks = banco.prepare(`PRAGMA foreign_key_list("${v.table}")`).all() as {
      id: number | bigint
      on_delete: string
    }[]
    const fk = fks.find((f) => Number(f.id) === Number(v.fkid))
    if (fk?.on_delete.toUpperCase() === 'CASCADE' && v.rowid !== null) {
      a_apagar.push({ tabela: v.table, rowid: v.rowid })
    } else if (!sem_cascade.includes(v.table)) {
      sem_cascade.push(v.table)
    }
  }
  if (sem_cascade.length > 0) {
    throw new Error(
      `O banco tem registros que apontam para dados inexistentes na(s) tabela(s) ${sem_cascade.join(', ')} (chave estrangeira sem exclusão em cascata). Nada foi apagado; corrija o banco manualmente.`,
    )
  }
  // Só apaga depois de confirmar que não há violação sem cascade (nada é apagado se a abertura falhar).
  const por_tabela = new Map<string, number>()
  for (const { tabela, rowid } of a_apagar) {
    banco.prepare(`DELETE FROM "${tabela}" WHERE rowid = ?`).run(rowid)
    por_tabela.set(tabela, (por_tabela.get(tabela) ?? 0) + 1)
  }
  let total = 0
  for (const [tabela, n] of por_tabela) {
    total += n
    log(`[banco] ${n} linha(s) órfã(s) removida(s) de ${tabela}`)
  }
  return total
}

export function obter_config(banco: DatabaseSync, chave: string): string | null {
  const linha = banco
    .prepare('SELECT valor FROM config WHERE chave = ?')
    .get(chave) as { valor: string } | undefined
  return linha ? linha.valor : null
}

// Upsert simples: insere ou substitui o valor da chave.
export function definir_config(banco: DatabaseSync, chave: string, valor: string): void {
  banco
    .prepare(
      'INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor',
    )
    .run(chave, valor)
}
