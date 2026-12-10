// consolidar-banco · 5.1 (D2) · Banco das migrações antigas é guardado ao lado, nunca apagado.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
let dir: string
let dir_antiga: string
let dir_nova: string
let caminho: string

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'banco-antigo-'))
  dir_antiga = path.join(dir, 'mig_antiga')
  dir_nova = path.join(dir, 'mig_nova')
  mkdirSync(dir_antiga)
  mkdirSync(dir_nova)
  writeFileSync(
    path.join(dir_antiga, '041_canais.sql'),
    'CREATE TABLE projetos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL);',
  )
  writeFileSync(path.join(dir_nova, '001_esquema.sql'), 'CREATE TABLE novo (x INTEGER);')
  caminho = path.join(dir, 'gangoy.sqlite')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

// Cria o banco "antigo" com 1 projeto, fecha e deixa um arquivo -wal ao lado.
function criar_banco_antigo(): void {
  const banco = abrir_banco(caminho, { dir_migrations: dir_antiga, log: () => {} })
  banco.prepare('INSERT INTO projetos (nome) VALUES (?)').run('Projeto antigo')
  banco.close()
  writeFileSync(caminho + '-wal', 'conteudo-wal-antigo')
}

function antigos(): string[] {
  return readdirSync(dir).filter((n) => n.includes('.antigo-'))
}

describe('banco antigo guardado', () => {
  it('banco_das_migracoes_antigas: guarda o arquivo, o -wal e abre um banco novo', () => {
    criar_banco_antigo()
    const logs: string[] = []
    const banco = abrir_banco(caminho, { dir_migrations: dir_nova, log: (m) => logs.push(m) })

    const nomes = banco.prepare('SELECT nome FROM migrations').all() as { nome: string }[]
    expect(nomes.map((n) => n.nome)).toEqual(['001_esquema.sql'])
    const tem_projetos = banco
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'projetos'")
      .get()
    expect(tem_projetos).toBeUndefined()
    banco.close()

    const arquivos = antigos()
    const principal = arquivos.find((n) => /^gangoy\.sqlite\.antigo-\d{8}-\d{6}$/.test(n))
    expect(principal).toBeDefined()
    const sufixo = principal!.slice('gangoy.sqlite'.length)
    expect(arquivos).toContain('gangoy.sqlite-wal' + sufixo)
    expect(readFileSync(path.join(dir, 'gangoy.sqlite-wal' + sufixo), 'utf8')).toBe('conteudo-wal-antigo')
    expect(logs.some((m) => m.includes(principal!))).toBe(true)

    // O projeto continua no arquivo guardado.
    const guardado = abrir_banco(path.join(dir, principal!), { dir_migrations: dir_antiga, log: () => {} })
    const projetos = guardado.prepare('SELECT nome FROM projetos').all() as { nome: string }[]
    expect(projetos.map((p) => p.nome)).toEqual(['Projeto antigo'])
    guardado.close()
  })

  it('banco_normal: nomes todos na pasta não mudam nada', () => {
    const b1 = abrir_banco(caminho, { dir_migrations: dir_antiga, log: () => {} })
    b1.close()
    const b2 = abrir_banco(caminho, { dir_migrations: dir_antiga, log: () => {} })
    b2.close()
    expect(antigos()).toEqual([])
  })

  it('renomeacao_falha: erro em pt-BR cita o arquivo e ele continua intacto', () => {
    criar_banco_antigo()
    const tamanho = readFileSync(caminho).length
    const renomear = () => {
      throw new Error('EPERM simulado')
    }
    expect(() =>
      abrir_banco(caminho, { dir_migrations: dir_nova, log: () => {}, renomear }),
    ).toThrow(/gangoy\.sqlite/)
    expect(existsSync(caminho)).toBe(true)
    expect(readFileSync(caminho).length).toBe(tamanho)
    expect(antigos()).toEqual([])
  })
})
