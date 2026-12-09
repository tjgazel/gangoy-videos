// F3 · T-5 · Migration 007_voz (spec: voz-tts / projetos / personagens):
//  - projetos.modo_voz ('narrado' | 'personagens', default 'narrado', CHECK)
//  - projetos.voz_narrador (default 'pf_dora'); personagens.voz;
//  - cenas.texto_fala e cenas.falante (NULL; cena antiga usa `descricao`)
//  - linhas pré-F3 recebem os defaults ao aplicar a migration
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'

const diretorio_migrations = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..', '..', '..', 'banco', 'migrations',
)

let dir: string
let arquivo: string
let banco: DatabaseSync

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-mig007-'))
  arquivo = path.join(dir, 'teste.sqlite')
  banco = abrir_banco(arquivo)
})

afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

type Coluna = { name: string; dflt_value: string | null }

function colunas(tabela: string): Coluna[] {
  return banco.prepare(`PRAGMA table_info(${tabela})`).all() as Coluna[]
}

function coluna(tabela: string, nome: string): Coluna | undefined {
  return colunas(tabela).find((c) => c.name === nome)
}

describe('F3 T-5 — migration 007_voz', () => {
  it('colunas_existem: as 5 colunas novas com defaults visíveis via PRAGMA', () => {
    expect(coluna('projetos', 'modo_voz')?.dflt_value).toBe("'narrado'")
    expect(coluna('projetos', 'voz_narrador')?.dflt_value).toBe("'pf_dora'")
    expect(coluna('personagens', 'voz')).toBeDefined()
    expect(coluna('cenas', 'texto_fala')).toBeDefined()
    expect(coluna('cenas', 'falante')).toBeDefined()
  })

  it('defaults_na_criacao: linha nova recebe os defaults', () => {
    banco.exec(
      `INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em)
       VALUES ('p-defaults', 'Título', 'llama3:8b', 1, 1)`,
    )
    const linha = banco
      .prepare('SELECT modo_voz, voz_narrador FROM projetos WHERE id = ?')
      .get('p-defaults') as { modo_voz: string; voz_narrador: string }
    expect(linha).toEqual({ modo_voz: 'narrado', voz_narrador: 'pf_dora' })
  })

  it('check_rejeita_modoinvalido: modo_voz fora do enum lança', () => {
    expect(() =>
      banco.exec(
        `INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em, modo_voz)
         VALUES ('p-invalido', 'Título', 'llama3:8b', 1, 1, 'xyz')`,
      ),
    ).toThrow()
  })

  it('legacy_linhas_existentes: linhas pré-F3 recebem os defaults ao aplicar 007', () => {
    const antigo = new DatabaseSync(path.join(dir, 'antigo.sqlite'))
    try {
      const nomes = readdirSync(diretorio_migrations)
        .filter((n) => n.toLowerCase().endsWith('.sql'))
        .sort()
      for (const nome of nomes) {
        // a 015 recria projetos lendo as colunas da 007; este teste cobre só o legado até a 014
        if (nome === '007_voz.sql' || nome >= '015') continue
        antigo.exec(readFileSync(path.join(diretorio_migrations, nome), 'utf8'))
      }
      antigo.exec(`
        INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em)
          VALUES ('p-antigo', 'Série Antiga', 'llama3:8b', 1, 1);
        INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em)
          VALUES ('c-1', 'p-antigo', 'Ana', 'loira', 'abc', 1);
        INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em)
          VALUES ('ce-1', 'p-antigo', 1, 'Ana fala', 'abc', 1);
      `)
      antigo.exec(readFileSync(path.join(diretorio_migrations, '007_voz.sql'), 'utf8'))
      const projeto = antigo
        .prepare('SELECT modo_voz, voz_narrador FROM projetos WHERE id = ?')
        .get('p-antigo') as { modo_voz: string; voz_narrador: string }
      expect(projeto).toEqual({ modo_voz: 'narrado', voz_narrador: 'pf_dora' })
      const personagem = antigo
        .prepare('SELECT voz FROM personagens WHERE id = ?')
        .get('c-1') as { voz: string | null }
      expect(personagem.voz).toBeNull()
      const cena = antigo
        .prepare('SELECT texto_fala, falante FROM cenas WHERE id = ?')
        .get('ce-1') as { texto_fala: string | null; falante: string | null }
      expect(cena.texto_fala).toBeNull()
      expect(cena.falante).toBeNull()
    } finally {
      antigo.close()
    }
  })

  it('aplicacao_idempotente: abrir_banco duas vezes não duplica colunas', () => {
    const segunda = abrir_banco(arquivo)
    try {
      expect(colunas('projetos').filter((c) => c.name === 'modo_voz')).toHaveLength(1)
      expect(colunas('cenas').filter((c) => c.name === 'falante')).toHaveLength(1)
      const linhas = segunda
        .prepare("SELECT nome FROM migrations WHERE nome = '007_voz.sql'")
        .all() as Array<{ nome: string }>
      expect(linhas).toHaveLength(1)
    } finally {
      segunda.close()
    }
  })
})
