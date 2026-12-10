// consolidar-banco · 3.1 · Esquema único (`001_esquema.sql`): tabelas, FKs, CHECKs e índices.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { canal_semente } from '../../apoio/canal_semente'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let caminho: string
let banco: DatabaseSync

const TABELAS = [
  'buscas', 'canais', 'canal_referencias', 'candidatos', 'cenas', 'config', 'documento_paginas', 'episodios',
  'fatos_documento', 'jobs', 'linhas_do_tempo', 'migrations', 'personagens', 'projetos', 'provedores',
  'referencias', 'referencias_videos', 'sugestoes_cena', 'temas', 'vozes_locais',
]

function abrir(): DatabaseSync {
  return abrir_banco(caminho, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
}

function inserir_projeto(id: string, canal_id: string | null, extra = ''): void {
  banco
    .prepare(`INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id${extra ? ', ' + extra.split('=')[0] : ''}) VALUES (?, 'T', 1, 1, ?${extra ? ', ' + extra.split('=')[1] : ''})`)
    .run(id, canal_id)
}

function inserir_tema(id: string, nome = id, canal_id: string | null = null): void {
  banco
    .prepare("INSERT INTO temas (id, nome, nome_chave, idiomas, palavras_chave, exclusoes, canal_id, criado_em, atualizado_em) VALUES (?, ?, ?, '[\"pt\"]', '[\"x\"]', '[]', ?, 1, 1)")
    .run(id, nome, nome.toLowerCase(), canal_id)
}

function inserir_busca(id: string, tema_id: string, fonte = 'api', estado = 'pendente'): void {
  banco
    .prepare("INSERT INTO buscas (id, tema_id, termos, fonte, estado, criada_em) VALUES (?, ?, '{}', ?, ?, 1)")
    .run(id, tema_id, fonte, estado)
}

function inserir_candidato(id: string, tema_id: string, canal_yt_id: string, extra: { estado?: string; referencia_id?: string | null } = {}): void {
  banco
    .prepare("INSERT INTO candidatos (id, tema_id, canal_yt_id, nome, url, idioma, amostra, estado, referencia_id, criado_em, atualizado_em) VALUES (?, ?, ?, 'N', 'https://www.youtube.com/channel/x', 'pt', '[]', ?, ?, 1, 1)")
    .run(id, tema_id, canal_yt_id, extra.estado ?? 'novo', extra.referencia_id ?? null)
}

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'esquema-'))
  caminho = path.join(dir, 'gangoy.sqlite')
  banco = abrir()
})
afterEach(() => {
  try { banco.close() } catch { /* já fechado */ }
  rmSync(dir, { recursive: true, force: true })
})

describe('esquema único', () => {
  it('banco novo: 001 e 002, 20 tabelas e sem sqlite_sequence', () => {
    expect(readdirSync(DIR_MIGRATIONS).filter((n) => n.endsWith('.sql'))).toEqual(['001_esquema.sql', '002_projetos_sem_modelo.sql'])
    const migracoes = (banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]).map((l) => l.nome)
    expect(migracoes).toEqual(['001_esquema.sql', '002_projetos_sem_modelo.sql'])
    const tabelas = (banco.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((l) => l.name)
    expect(tabelas).toEqual([...TABELAS].sort())
    expect(tabelas).not.toContain('sqlite_sequence')
  })

  it('reabrir não reaplica migrações', () => {
    banco.close()
    banco = abrir()
    const n = banco.prepare('SELECT COUNT(*) AS n FROM migrations').get() as { n: number }
    expect(Number(n.n)).toBe(2)
  })

  // modelo-padrao · 3.1 (D9a): banco em uso (só o 001) preserva os dados e roda só a 002.
  it('banco só com o 001, um projeto com modelo e as chaves antigas: só a 002 roda e os dados ficam', () => {
    banco.close()
    const dir_so_001 = path.join(dir, 'migracoes-001')
    mkdirSync(dir_so_001)
    copyFileSync(path.join(DIR_MIGRATIONS, '001_esquema.sql'), path.join(dir_so_001, '001_esquema.sql'))
    const caminho_antigo = path.join(dir, 'em-uso.sqlite')
    const velho = abrir_banco(caminho_antigo, { dir_migrations: dir_so_001, log: () => {} })
    const canal = canal_semente(velho)
    velho.prepare("INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em, canal_id) VALUES ('p1', 'Série', 'qwen', 1, 1, ?)").run(canal)
    velho.prepare("INSERT INTO config (chave, valor) VALUES ('ollama_modelo_texto', 'a'), ('ollama_modelo_visao', 'b'), ('youtube_chave', 'k')").run()
    velho.close()

    banco = abrir_banco(caminho_antigo, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
    const migracoes = (banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]).map((l) => l.nome)
    expect(migracoes).toEqual(['001_esquema.sql', '002_projetos_sem_modelo.sql'])
    const colunas = (banco.prepare("SELECT name FROM pragma_table_info('projetos')").all() as { name: string }[]).map((l) => l.name)
    expect(colunas).not.toContain('modelo')
    expect(banco.prepare("SELECT titulo FROM projetos WHERE id = 'p1'").get()).toEqual({ titulo: 'Série' })
    const chaves = (banco.prepare('SELECT chave FROM config ORDER BY chave').all() as { chave: string }[]).map((l) => l.chave)
    expect(chaves).toEqual(['youtube_chave'])
    expect(readdirSync(dir).filter((n) => n.includes('.antigo-'))).toEqual([])
  })

  it('jobs.iniciado_em vem da 001', () => {
    const colunas = (banco.prepare('PRAGMA table_info(jobs)').all() as { name: string }[]).map((c) => c.name)
    expect(colunas).toContain('iniciado_em')
  })

  it('projetos sem estilo nem checkpoint', () => {
    const colunas = (banco.prepare("SELECT name FROM pragma_table_info('projetos')").all() as { name: string }[]).map((l) => l.name)
    expect(colunas).not.toContain('estilo')
    expect(colunas).not.toContain('checkpoint')
  })

  it("modelo_movimento: padrão 'wan' e só aceita 'wan'", () => {
    const canal = canal_semente(banco)
    inserir_projeto('p1', canal)
    const l = banco.prepare("SELECT modelo_movimento FROM projetos WHERE id = 'p1'").get() as { modelo_movimento: string }
    expect(l.modelo_movimento).toBe('wan')
    expect(() => inserir_projeto('p2', canal, "modelo_movimento='ltx'")).toThrow(/CHECK/i)
  })

  it('projeto sem canal (nulo ou inexistente) é recusado', () => {
    expect(() => inserir_projeto('p1', null)).toThrow()
    expect(() => inserir_projeto('p2', 'canal-que-nao-existe')).toThrow(/FOREIGN KEY/i)
  })

  it('canal com série não sai', () => {
    const canal = canal_semente(banco)
    inserir_projeto('p1', canal)
    expect(() => banco.prepare('DELETE FROM canais WHERE id = ?').run(canal)).toThrow(/FOREIGN KEY/i)
    expect(banco.prepare('SELECT id FROM canais WHERE id = ?').get(canal)).toBeTruthy()
    expect(banco.prepare('SELECT id FROM projetos WHERE id = ?').get('p1')).toBeTruthy()
  })

  it('job sem projeto é aceito; com projeto inexistente, não; e apaga junto com o projeto', () => {
    const insere = (id: string, projeto: string | null) =>
      banco
        .prepare("INSERT INTO jobs (id, nome, prioridade, status, criado_em, projeto_id) VALUES (?, 'x', 'batch', 'pendente', 1, ?)")
        .run(id, projeto)
    expect(() => insere('j1', null)).not.toThrow()
    expect(() => insere('j2', 'nao-existe')).toThrow(/FOREIGN KEY/i)
    inserir_projeto('p1', canal_semente(banco))
    insere('j3', 'p1')
    banco.prepare('DELETE FROM projetos WHERE id = ?').run('p1')
    const ids = (banco.prepare('SELECT id FROM jobs').all() as { id: string }[]).map((l) => l.id)
    expect(ids).toEqual(['j1'])
  })

  it('apagar o projeto leva cenas, páginas, episódios e linhas do tempo (CASCADE)', () => {
    inserir_projeto('p1', canal_semente(banco))
    banco.prepare("INSERT INTO documento_paginas (projeto_id, numero, texto) VALUES ('p1', 1, 't')").run()
    banco.prepare("INSERT INTO episodios (projeto_id, numero) VALUES ('p1', 1)").run()
    banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p1', 1, 'd', 's', 1)").run()
    banco.prepare("INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em) VALUES ('p1', 1, 1, '{}', '{}', '{}', 1, 1)").run()
    expect(() => banco.prepare("INSERT INTO documento_paginas (projeto_id, numero, texto) VALUES ('fantasma', 1, 't')").run()).toThrow(/FOREIGN KEY/i)
    banco.prepare('DELETE FROM projetos WHERE id = ?').run('p1')
    for (const t of ['documento_paginas', 'episodios', 'cenas', 'linhas_do_tempo']) {
      const n = banco.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }
      expect(Number(n.n), t).toBe(0)
    }
  })

  it('booleano e faixas inválidos são recusados', () => {
    const canal = canal_semente(banco)
    expect(() => inserir_projeto('p1', canal, 'fallback_ken_burns=2')).toThrow(/CHECK/i)
    expect(() => inserir_projeto('p2', canal, 'max_min_episodio=11')).toThrow(/CHECK/i)
    inserir_projeto('p3', canal)
    expect(() => banco.prepare("INSERT INTO episodios (projeto_id, numero, frases_faltando) VALUES ('p3', 1, -1)").run()).toThrow(/CHECK/i)
    expect(() => banco.prepare("INSERT INTO fatos_documento (id, projeto_id, ordem, texto, pagina, importancia, selecionado) VALUES ('f', 'p3', 1, 't', 1, 'detalhe', 2)").run()).toThrow(/CHECK/i)
    expect(() => banco.prepare("INSERT INTO jobs (id, nome, prioridade, status, criado_em, progresso) VALUES ('j', 'x', 'batch', 'pendente', 1, 101)").run()).toThrow(/CHECK/i)
  })

  it('datas do canal são inteiros', () => {
    const canal = canal_semente(banco)
    const l = banco.prepare('SELECT typeof(criado_em) AS a, typeof(atualizado_em) AS b FROM canais WHERE id = ?').get(canal) as { a: string; b: string }
    expect(l).toEqual({ a: 'integer', b: 'integer' })
  })

  it('colunas e índices removidos não existem', () => {
    const colunas = (banco.prepare("SELECT name FROM pragma_table_info('projetos')").all() as { name: string }[]).map((l) => l.name)
    expect(colunas).not.toContain('provedor_elenco')
    expect(colunas).not.toContain('seguir_documento')
    expect(colunas).not.toContain('modelo')
    const indices = (banco.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as { name: string }[]).map((l) => l.name)
    for (const i of ['idx_jobs_status', 'idx_jobs_ordenar_pendentes', 'idx_cenas_projeto_ordem']) expect(indices).not.toContain(i)
  })

  it('a fila ainda usa índice de jobs', () => {
    const plano = banco
      .prepare("EXPLAIN QUERY PLAN SELECT * FROM jobs WHERE status = 'pendente' AND gpu IS NULL ORDER BY (prioridade = 'batch') ASC, criado_em ASC, rowid ASC LIMIT 1")
      .all() as { detail: string }[]
    const texto = plano.map((p) => p.detail).join(' | ')
    expect(texto).toMatch(/USING (COVERING )?INDEX idx_jobs_/)
    expect(texto).not.toMatch(/SCAN jobs(?! USING)/)
  })

  // descobrir-canais · 1.2 · Tabelas do radar e de candidatos.
  it('apagar o tema leva as buscas e os candidatos (CASCADE)', () => {
    inserir_tema('t1')
    inserir_tema('t2')
    inserir_busca('b1', 't1')
    inserir_busca('b2', 't1')
    inserir_busca('b3', 't2')
    for (const c of ['c1', 'c2', 'c3']) inserir_candidato(`k-${c}`, 't1', c)
    inserir_candidato('k-outro', 't2', 'c1')
    banco.prepare('DELETE FROM temas WHERE id = ?').run('t1')
    expect(banco.prepare("SELECT COUNT(*) AS n FROM buscas WHERE tema_id = 't1'").get()).toEqual({ n: 0 })
    expect(banco.prepare("SELECT COUNT(*) AS n FROM candidatos WHERE tema_id = 't1'").get()).toEqual({ n: 0 })
    expect(banco.prepare("SELECT COUNT(*) AS n FROM buscas WHERE tema_id = 't2'").get()).toEqual({ n: 1 })
    expect(banco.prepare("SELECT COUNT(*) AS n FROM candidatos WHERE tema_id = 't2'").get()).toEqual({ n: 1 })
  })

  it('o nome do tema é único e a busca de tema inexistente é recusada', () => {
    inserir_tema('t1', 'Mistérios')
    expect(() => inserir_tema('t2', 'Mistérios')).toThrow(/UNIQUE/i)
    expect(() => inserir_busca('b1', 'fantasma')).toThrow(/FOREIGN KEY/i)
  })

  it('busca com fonte ou estado fora da lista é recusada', () => {
    inserir_tema('t1')
    expect(() => inserir_busca('b1', 't1', 'site')).toThrow(/CHECK/i)
    expect(() => inserir_busca('b2', 't1', 'api', 'pausada')).toThrow(/CHECK/i)
    for (const [i, estado] of ['pendente', 'executando', 'concluida', 'erro'].entries()) inserir_busca(`ok${i}`, 't1', 'ytdlp', estado)
  })

  it('apagar o canal do tema deixa o tema com canal_id nulo (SET NULL)', () => {
    const canal = canal_semente(banco)
    inserir_tema('t1', 't1', canal)
    banco.prepare('DELETE FROM canais WHERE id = ?').run(canal)
    expect(banco.prepare("SELECT canal_id FROM temas WHERE id = 't1'").get()).toEqual({ canal_id: null })
  })

  it('o mesmo canal do YouTube é único por tema, mas pode estar em outro tema', () => {
    inserir_tema('t1')
    inserir_tema('t2')
    inserir_candidato('k1', 't1', 'UC1')
    expect(() => inserir_candidato('k2', 't1', 'UC1')).toThrow(/UNIQUE/i)
    expect(() => inserir_candidato('k3', 't2', 'UC1')).not.toThrow()
  })

  it('candidato com estado ou idioma fora da lista é recusado', () => {
    inserir_tema('t1')
    expect(() => inserir_candidato('k1', 't1', 'UC1', { estado: 'talvez' })).toThrow(/CHECK/i)
    expect(() => banco.prepare("INSERT INTO candidatos (id, tema_id, canal_yt_id, nome, url, idioma, amostra, criado_em, atualizado_em) VALUES ('k2', 't1', 'UC2', 'N', 'u', 'es', '[]', 1, 1)").run()).toThrow(/CHECK/i)
    for (const [i, estado] of ['novo', 'salvo', 'descartado', 'referencia'].entries()) inserir_candidato(`ok${i}`, 't1', `UCok${i}`, { estado })
  })

  it('apagar a referência do candidato deixa referencia_id nulo (SET NULL)', () => {
    inserir_tema('t1')
    banco.prepare("INSERT INTO referencias (id, tipo, url, nome, estado, criada_em, atualizada_em) VALUES ('r1', 'canal', 'https://www.youtube.com/@x', 'X', 'pronta', 1, 1)").run()
    inserir_candidato('k1', 't1', 'UC1', { estado: 'referencia', referencia_id: 'r1' })
    banco.prepare('DELETE FROM referencias WHERE id = ?').run('r1')
    expect(banco.prepare("SELECT referencia_id, estado FROM candidatos WHERE id = 'k1'").get()).toEqual({ referencia_id: null, estado: 'referencia' })
  })
})
