// consolidar-banco · 3.1 · Esquema único (`001_esquema.sql`): tabelas, FKs, CHECKs e índices.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'
import { DADOS_FICCAO } from '../../../backend/formatos/prontos'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let caminho: string
let banco: DatabaseSync

const TABELAS = [
  'buscas', 'canais', 'canal_referencias', 'candidatas_referencia', 'candidatos', 'cenas', 'config', 'documento_paginas', 'episodios',
  'fatos_documento', 'formatos', 'jobs', 'linhas_do_tempo', 'migrations', 'pacotes', 'personagens', 'projetos', 'provedores',
  'referencias', 'referencias_videos', 'sugestoes_cena', 'temas', 'vozes_locais',
]

const MIGRACOES = ['001_esquema.sql', '002_projetos_sem_modelo.sql', '003_formatos.sql', '004_pacotes.sql', '005_vozes_idioma_licenca.sql', '006_vozes_da_serie.sql', '007_vozes_sem_dono.sql', '008_referencias_visuais.sql']

function abrir(): DatabaseSync {
  return abrir_banco(caminho, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
}

function inserir_projeto(id: string, canal_id: string | null, extra = ''): void {
  banco
    .prepare(`INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato${extra ? ', ' + extra.split('=')[0] : ''}) VALUES (?, 'T', 1, 1, ?, ?${extra ? ', ' + extra.split('=')[1] : ''})`)
    .run(id, canal_id, formato_json_padrao_teste())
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
  it('banco novo: 001 a 008, 23 tabelas e sem sqlite_sequence', () => {
    expect(readdirSync(DIR_MIGRATIONS).filter((n) => n.endsWith('.sql'))).toEqual(MIGRACOES)
    const migracoes = (banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]).map((l) => l.nome)
    expect(migracoes).toEqual(MIGRACOES)
    const tabelas = (banco.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((l) => l.name)
    expect(tabelas).toEqual([...TABELAS].sort())
    expect(tabelas).not.toContain('sqlite_sequence')
  })

  it('reabrir não reaplica migrações', () => {
    banco.close()
    banco = abrir()
    const n = banco.prepare('SELECT COUNT(*) AS n FROM migrations').get() as { n: number }
    expect(Number(n.n)).toBe(8)
  })

  // modelo-padrao · 3.1 (D9a): banco em uso (só o 001) preserva os dados e roda só a 002.
  it('banco só com o 001, um projeto com modelo e as chaves antigas: a 002 a 008 rodam e os dados ficam', () => {
    banco.close()
    const dir_so_001 = path.join(dir, 'migracoes-001')
    mkdirSync(dir_so_001)
    copyFileSync(path.join(DIR_MIGRATIONS, '001_esquema.sql'), path.join(dir_so_001, '001_esquema.sql'))
    const caminho_antigo = path.join(dir, 'em-uso.sqlite')
    const velho = abrir_banco(caminho_antigo, { dir_migrations: dir_so_001, log: () => {} })
    const canal = canal_semente(velho)
    velho.prepare("INSERT INTO projetos (id, titulo, modelo, max_min_episodio, criado_em, atualizado_em, canal_id) VALUES ('p1', 'Série', 'qwen', 7, 1, 1, ?)").run(canal)
    velho.prepare("INSERT INTO config (chave, valor) VALUES ('ollama_modelo_texto', 'a'), ('ollama_modelo_visao', 'b'), ('youtube_chave', 'k')").run()
    velho.close()

    banco = abrir_banco(caminho_antigo, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
    const migracoes = (banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]).map((l) => l.nome)
    expect(migracoes).toEqual(MIGRACOES)
    const colunas = (banco.prepare("SELECT name FROM pragma_table_info('projetos')").all() as { name: string }[]).map((l) => l.name)
    expect(colunas).not.toContain('modelo')
    expect(colunas).not.toContain('max_min_episodio')
    const formato = JSON.parse((banco.prepare("SELECT formato FROM projetos WHERE id = 'p1'").get() as { formato: string }).formato)
    expect(formato.dados).toEqual({ ...DADOS_FICCAO, forma: { ...DADOS_FICCAO.forma, duracao_min: 7 } })
    expect(banco.prepare("SELECT titulo FROM projetos WHERE id = 'p1'").get()).toEqual({ titulo: 'Série' })
    const chaves = (banco.prepare('SELECT chave FROM config ORDER BY chave').all() as { chave: string }[]).map((l) => l.chave)
    expect(chaves).toEqual(['youtube_chave'])
    expect(readdirSync(dir).filter((n) => n.includes('.antigo-'))).toEqual([])
  })

  // formatos · 1.2 · Tabela formatos e colunas de formato em projetos.
  it('tabela formatos vazia; origem pronto é recusada', () => {
    expect(banco.prepare('SELECT COUNT(*) AS n FROM formatos').get()).toEqual({ n: 0 })
    const ins = (origem: string) => banco
      .prepare("INSERT INTO formatos (id, nome, origem, dados, origem_campos, criado_em, atualizado_em) VALUES ('f1', 'F', ?, '{}', '{}', 1, 1)")
      .run(origem)
    expect(() => ins('pronto')).toThrow(/CHECK/i)
    for (const o of ['referencias', 'zero', 'copia']) { ins(o); banco.exec("DELETE FROM formatos") }
  })

  it('projetos.formato é NOT NULL sem padrão e formato_origem_id aceita nulo, sem FK', () => {
    const colunas = banco.prepare("SELECT name, \"notnull\" AS nn, dflt_value AS padrao FROM pragma_table_info('projetos') WHERE name IN ('formato', 'formato_origem_id')").all() as { name: string; nn: number; padrao: unknown }[]
    expect(colunas.find((c) => c.name === 'formato')).toMatchObject({ nn: 1, padrao: null })
    expect(colunas.find((c) => c.name === 'formato_origem_id')).toMatchObject({ nn: 0 })
    const canal = canal_semente(banco)
    expect(() => banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id) VALUES ('s1', 'T', 1, 1, ?)").run(canal)).toThrow(/NOT NULL/i)
    expect(() => banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('s2', 'T', 1, 1, ?, NULL)").run(canal)).toThrow(/NOT NULL/i)
    banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato, formato_origem_id) VALUES ('s3', 'T', 1, 1, ?, '{}', 'pronto:ficcao')").run(canal)
  })

  it('índices de projetos continuam depois da 003', () => {
    const indices = (banco.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'projetos'").all() as { name: string }[]).map((l) => l.name)
    expect(indices).toEqual(expect.arrayContaining(['idx_projetos_alias', 'idx_projetos_canal', 'idx_projetos_criado_em']))
  })

  it('banco com 001 e 002, série de 7 min com episódio e cenas: só a 003 a 008 rodam e tudo fica', () => {
    banco.close()
    const dir_antigo = path.join(dir, 'migracoes-001-002')
    mkdirSync(dir_antigo)
    for (const n of MIGRACOES.slice(0, 2)) copyFileSync(path.join(DIR_MIGRATIONS, n), path.join(dir_antigo, n))
    const caminho_antigo = path.join(dir, 'em-uso2.sqlite')
    const velho = abrir_banco(caminho_antigo, { dir_migrations: dir_antigo, log: () => {} })
    const canal = canal_semente(velho)
    velho.prepare("INSERT INTO projetos (id, titulo, alias, max_min_episodio, criado_em, atualizado_em, canal_id) VALUES ('p1', 'Série', 'serie', 7, 1, 1, ?)").run(canal)
    velho.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E', 'R')").run()
    velho.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p1', 1, 'd', 's', 1), ('c2', 'p1', 2, 'd', 's', 1)").run()
    velho.close()

    banco = abrir_banco(caminho_antigo, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
    expect((banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]).map((l) => l.nome)).toEqual(MIGRACOES)
    const p = banco.prepare("SELECT titulo, alias, canal_id, formato, formato_origem_id FROM projetos WHERE id = 'p1'").get() as { titulo: string; alias: string; canal_id: string; formato: string; formato_origem_id: string }
    expect(p).toMatchObject({ titulo: 'Série', alias: 'serie', canal_id: canal, formato_origem_id: 'pronto:ficcao' })
    const f = JSON.parse(p.formato)
    expect(f.dados).toEqual({ ...DADOS_FICCAO, forma: { ...DADOS_FICCAO.forma, duracao_min: 7 } })
    expect(f.origem_campos['forma.duracao_min']).toBe('voce')
    expect(Object.entries(f.origem_campos).filter(([, v]) => v === 'pronto')).toHaveLength(Object.keys(f.origem_campos).length - 1)
    expect(banco.prepare('SELECT COUNT(*) AS n FROM episodios WHERE projeto_id = ?').get('p1')).toEqual({ n: 1 })
    expect(banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ?').get('p1')).toEqual({ n: 2 })
    expect(Number((banco.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number | bigint }).foreign_keys)).toBe(1)
    expect(banco.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    banco.prepare("DELETE FROM projetos WHERE id = 'p1'").run()
    expect(banco.prepare('SELECT COUNT(*) AS n FROM cenas').get()).toEqual({ n: 0 })
  })

  // pacote-publicacao · 1.2 · Tabela pacotes (004), sem mexer nas tabelas existentes.
  it('banco com 001 a 003, série com 2 episódios e 3 cenas: só a 004 e a 005 rodam, tudo fica e pacotes nasce vazia', () => {
    banco.close()
    const dir_antigo = path.join(dir, 'migracoes-001-003')
    mkdirSync(dir_antigo)
    for (const n of MIGRACOES.slice(0, 3)) copyFileSync(path.join(DIR_MIGRATIONS, n), path.join(dir_antigo, n))
    const caminho_antigo = path.join(dir, 'em-uso3.sqlite')
    const velho = abrir_banco(caminho_antigo, { dir_migrations: dir_antigo, log: () => {} })
    const canal = canal_semente(velho)
    velho.prepare("INSERT INTO projetos (id, titulo, alias, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'Série', 'serie', 1, 1, ?, ?)").run(canal, formato_json_padrao_teste())
    velho.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E1', 'R1'), ('p1', 2, 'E2', 'R2')").run()
    velho.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p1', 1, 'd', 's', 1), ('c2', 'p1', 2, 'd', 's', 1), ('c3', 'p1', 3, 'd', 's', 1)").run()
    const antes = velho.prepare("SELECT * FROM projetos WHERE id = 'p1'").get()
    velho.close()

    banco = abrir_banco(caminho_antigo, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
    expect((banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]).map((l) => l.nome)).toEqual(MIGRACOES)
    expect(banco.prepare("SELECT * FROM projetos WHERE id = 'p1'").get()).toEqual(antes)
    expect(banco.prepare('SELECT COUNT(*) AS n FROM episodios').get()).toEqual({ n: 2 })
    expect(banco.prepare('SELECT COUNT(*) AS n FROM cenas').get()).toEqual({ n: 3 })
    expect(banco.prepare('SELECT COUNT(*) AS n FROM pacotes').get()).toEqual({ n: 0 })
    expect(Number((banco.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number | bigint }).foreign_keys)).toBe(1)
    expect(banco.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  // vozes-ampliadas · 1.1 · Idioma, fonte, licença e link na vozes_locais (005).
  it('banco com 001 a 004, 14 vozes padrão, uma voz do usuário e personagem com voz: só a 005 roda e as padrão ficam pt', () => {
    banco.close()
    const dir_antigo = path.join(dir, 'migracoes-001-004')
    mkdirSync(dir_antigo)
    for (const n of MIGRACOES.slice(0, 4)) copyFileSync(path.join(DIR_MIGRATIONS, n), path.join(dir_antigo, n))
    const caminho_antigo = path.join(dir, 'em-uso4.sqlite')
    const velho = abrir_banco(caminho_antigo, { dir_migrations: dir_antigo, log: () => {} })
    const ins = velho.prepare("INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, genero, faixa_etaria, criada_em) VALUES (?, ?, 'desenhada', 'd', 1, 'feminino', 'adulto', 1)")
    for (let i = 1; i <= 14; i++) ins.run(`padrao-chave_${i}`, `Padrão ${i}`)
    ins.run('voz-usuario', 'Minha voz')
    const antes = velho.prepare("SELECT id, nome, tipo, descricao, semente, genero, faixa_etaria, criada_em FROM vozes_locais ORDER BY id").all()
    velho.close()

    banco = abrir_banco(caminho_antigo, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
    expect((banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]).map((l) => l.nome)).toEqual(MIGRACOES)
    expect(banco.prepare("SELECT id, nome, tipo, descricao, semente, genero, faixa_etaria, criada_em FROM vozes_locais ORDER BY id").all()).toEqual(antes)
    expect(banco.prepare("SELECT COUNT(*) AS n FROM vozes_locais WHERE id LIKE 'padrao-%' AND idioma = 'pt'").get()).toEqual({ n: 14 })
    expect(banco.prepare("SELECT idioma, fonte, licenca, link_fonte FROM vozes_locais WHERE id = 'voz-usuario'").get())
      .toEqual({ idioma: null, fonte: null, licenca: null, link_fonte: null })
    expect(banco.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('idioma inválido é recusado; pt, en e nulo passam', () => {
    const ins = (id: string, idioma: string | null) =>
      banco.prepare("INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, idioma, criada_em) VALUES (?, ?, 'desenhada', 'd', 1, ?, 1)").run(id, id, idioma)
    expect(() => ins('a', 'es')).toThrow(/CHECK/i)
    ins('b', 'pt'); ins('c', 'en'); ins('d', null)
  })

  const inserir_pacote = (projeto: string, numero: number) =>
    banco.prepare("INSERT INTO pacotes (projeto_id, numero, criado_em, atualizado_em) VALUES (?, ?, 1, 1)").run(projeto, numero)

  it('pacote de episódio inexistente é recusado e as colunas têm os padrões', () => {
    const canal = canal_semente(banco)
    inserir_projeto('p1', canal)
    expect(() => inserir_pacote('p1', 1)).toThrow(/FOREIGN KEY/i)
    banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E', 'R')").run()
    inserir_pacote('p1', 1)
    expect(banco.prepare("SELECT titulos, titulo, promessa, capa_variacao, capa_assinatura, aprovado_em, assinatura_roteiro, descricao, tags FROM pacotes").get())
      .toEqual({ titulos: '[]', titulo: null, promessa: '', capa_variacao: 0, capa_assinatura: null, aprovado_em: null, assinatura_roteiro: null, descricao: '', tags: '[]' })
    expect(() => inserir_pacote('p1', 1)).toThrow(/UNIQUE|PRIMARY/i)
  })

  it('apagar o episódio ou a série apaga o pacote (CASCADE)', () => {
    const canal = canal_semente(banco)
    inserir_projeto('p1', canal)
    inserir_projeto('p2', canal)
    banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E', 'R'), ('p1', 2, 'E', 'R'), ('p2', 1, 'E', 'R')").run()
    inserir_pacote('p1', 1); inserir_pacote('p1', 2); inserir_pacote('p2', 1)
    banco.prepare("DELETE FROM episodios WHERE projeto_id = 'p1' AND numero = 1").run()
    expect(banco.prepare('SELECT projeto_id, numero FROM pacotes ORDER BY projeto_id, numero').all()).toEqual([{ projeto_id: 'p1', numero: 2 }, { projeto_id: 'p2', numero: 1 }])
    banco.prepare("DELETE FROM projetos WHERE id = 'p2'").run()
    expect(banco.prepare('SELECT projeto_id, numero FROM pacotes').all()).toEqual([{ projeto_id: 'p1', numero: 2 }])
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
    expect(() => inserir_projeto('p2', canal, 'duracao_cena_s=31')).toThrow(/CHECK/i)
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
    expect(colunas).not.toContain('max_min_episodio')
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

describe('referencias-visuais · 2.1 · migração 008', () => {
  function inserir_ficha(id: string, projeto = 'p1'): void {
    banco.prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em) VALUES (?, ?, ?, 'd', 'abc', 1)").run(id, projeto, `Ficha ${id}`)
  }
  function inserir_candidata(ficha: string, indice: number): void {
    banco.prepare("INSERT INTO candidatas_referencia (personagem_id, indice, assinatura, seed, criada_em) VALUES (?, ?, 'a', '1', 1)").run(ficha, indice)
  }

  it('banco em uso (até a 007) migra sem mudar as fichas: rodada 0 e as outras três colunas nulas', () => {
    banco.close()
    const dir_antigo = path.join(dir, 'ate-007')
    mkdirSync(dir_antigo)
    for (const n of readdirSync(DIR_MIGRATIONS).filter((n) => n < '008')) copyFileSync(path.join(DIR_MIGRATIONS, n), path.join(dir_antigo, n))
    const caminho_antigo = path.join(dir, 'uso.sqlite')
    const velho = abrir_banco(caminho_antigo, { dir_migrations: dir_antigo, log: () => {} })
    velho.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'T', 1, 1, ?, ?)").run(canal_semente(velho), formato_json_padrao_teste())
    velho.prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em, tipo) VALUES ('f1', 'p1', 'Ana', 'ruiva', 's1', 5, 'personagem'), ('f2', 'p1', 'Cabana', 'madeira', 's2', 6, 'cenario')").run()
    const antes = velho.prepare('SELECT * FROM personagens ORDER BY id').all()
    velho.close()

    banco = abrir_banco(caminho_antigo, { dir_migrations: DIR_MIGRATIONS, log: () => {} })
    const depois = banco.prepare('SELECT * FROM personagens ORDER BY id').all() as Record<string, unknown>[]
    expect(depois).toEqual(antes.map((l) => ({ ...l, referencia_rodada: 0, referencia_indice: null, referencia_assinatura: null, referencia_aprovada_em: null })))
    expect(banco.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('índice aprovado fora de 1 a 4 e rodada negativa são recusados', () => {
    inserir_projeto('p1', canal_semente(banco))
    inserir_ficha('f1')
    const atualizar = (coluna: string, valor: number) => banco.prepare(`UPDATE personagens SET ${coluna} = ? WHERE id = 'f1'`).run(valor)
    expect(() => atualizar('referencia_indice', 5)).toThrow(/CHECK/i)
    expect(() => atualizar('referencia_indice', 0)).toThrow(/CHECK/i)
    expect(() => atualizar('referencia_rodada', -1)).toThrow(/CHECK/i)
    expect(() => atualizar('referencia_indice', 4)).not.toThrow()
    expect(() => atualizar('referencia_rodada', 2)).not.toThrow()
  })

  it('candidata: chave (ficha, índice), índice de 1 a 4 e cascata ao apagar a série', () => {
    inserir_projeto('p1', canal_semente(banco))
    inserir_ficha('f1')
    expect(() => inserir_candidata('f1', 5)).toThrow(/CHECK/i)
    expect(() => inserir_candidata('f1', 0)).toThrow(/CHECK/i)
    inserir_candidata('f1', 1)
    inserir_candidata('f1', 4)
    expect(() => inserir_candidata('f1', 1)).toThrow(/UNIQUE|PRIMARY/i)
    expect(() => inserir_candidata('inexistente', 2)).toThrow(/FOREIGN/i)
    banco.prepare("DELETE FROM projetos WHERE id = 'p1'").run()
    expect(banco.prepare('SELECT COUNT(*) AS n FROM candidatas_referencia').get()).toEqual({ n: 0 })
  })
})
