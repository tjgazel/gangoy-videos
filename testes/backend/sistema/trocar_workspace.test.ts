// migrar-workspace · 3.2 · mover_workspace e abrir_workspace (sem HTTP).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { abrir_banco, definir_config, obter_config } from '../../../backend/nucleo/banco'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import {
  abrir_workspace,
  mover_workspace,
  validar_workspace_existente,
} from '../../../backend/sistema/trocar_workspace'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'

const silencioso = { log: () => {} }

let raiz: string
let origem: string

function criar_workspace(dir: string, projetos: string[]): DatabaseSync {
  mkdirSync(path.join(dir, 'logs'), { recursive: true })
  const banco = abrir_banco(path.join(dir, 'gangoy.sqlite'), silencioso)
  definir_config(banco, 'workspace_caminho', dir)
  for (const alias of projetos) {
    banco
      .prepare(
        'INSERT INTO projetos (id, titulo, criado_em, atualizado_em, alias, canal_id, formato) VALUES (?, ?, 1, 1, ?, ?, ?)',
      )
      .run(`id_${alias}`, alias, alias, canal_semente(banco), formato_json_padrao_teste())
    const cena = path.join(dir, 'projetos', alias, 'cena_1')
    mkdirSync(cena, { recursive: true })
    writeFileSync(path.join(cena, 'imagem.png'), Buffer.alloc(1234, 7))
    writeFileSync(path.join(cena, 'voz.wav'), `audio de ${alias}`)
  }
  return banco
}

function erro_de(fn: () => unknown): ErroOperacional {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ErroOperacional)
    return e as ErroOperacional
  }
  throw new Error('esperava ErroOperacional')
}

beforeEach(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'trocar-ws-'))
  origem = path.join(raiz, 'origem')
})

afterEach(() => {
  rmSync(raiz, { recursive: true, force: true })
})

describe('mover_workspace', () => {
  // 6.2: sem as datas, o vídeo final copiado parecia mais velho que as cenas ("desatualizado").
  it('preserva as datas de modificação dos arquivos', () => {
    const banco = criar_workspace(origem, ['alfa'])
    const arquivo = path.join(origem, 'projetos', 'alfa', 'cena_1', 'imagem.png')
    const antiga = new Date('2026-01-02T03:04:05Z')
    utimesSync(arquivo, antiga, antiga)
    const destino = path.join(raiz, 'destino')
    mover_workspace(banco, origem, destino)
    banco.close()
    const copia = statSync(path.join(destino, 'projetos', 'alfa', 'cena_1', 'imagem.png'))
    expect(Math.abs(copia.mtimeMs - antiga.getTime())).toBeLessThan(2000)
  })

  it('Mover sem perda', () => {
    const banco = criar_workspace(origem, ['alfa', 'beta'])
    const arquivo = path.join(origem, 'projetos', 'alfa', 'cena_1', 'imagem.png')
    const parametros = JSON.stringify({ saida: arquivo, outra: arquivo.replaceAll('\\', '/') })
    banco
      .prepare(
        "INSERT INTO jobs (id, nome, prioridade, status, criado_em, parametros) VALUES ('j1', 'render', 'batch', 'concluido', 1, ?)",
      )
      .run(parametros)
    const destino = path.join(raiz, 'novo', 'ws')

    const ponteiro = mover_workspace(banco, origem, destino)
    banco.close()

    expect(ponteiro).toEqual({ caminho: destino, apagar_origem: origem })
    expect(existsSync(path.join(destino, 'logs'))).toBe(true)
    const novo = new DatabaseSync(path.join(destino, 'gangoy.sqlite'))
    try {
      const total = novo.prepare('SELECT COUNT(*) AS n FROM projetos').get() as { n: number }
      expect(total.n).toBe(2)
      const job = novo.prepare("SELECT parametros FROM jobs WHERE id = 'j1'").get() as {
        parametros: string
      }
      const lido = JSON.parse(job.parametros) as { saida: string; outra: string }
      const esperado = path.join(destino, 'projetos', 'alfa', 'cena_1', 'imagem.png')
      expect(lido.saida).toBe(esperado)
      expect(lido.outra).toBe(esperado.replaceAll('\\', '/'))
      expect(obter_config(novo, 'workspace_caminho')).toBe(destino)
    } finally {
      novo.close()
    }
    for (const alias of ['alfa', 'beta']) {
      const rel = path.join('projetos', alias, 'cena_1')
      expect(readFileSync(path.join(destino, rel, 'imagem.png'))).toEqual(
        readFileSync(path.join(origem, rel, 'imagem.png')),
      )
      expect(readFileSync(path.join(destino, rel, 'voz.wav'), 'utf8')).toBe(`audio de ${alias}`)
    }
    // A origem continua intacta (apagar é do boot seguinte).
    expect(existsSync(arquivo)).toBe(true)
    const antigo = new DatabaseSync(path.join(origem, 'gangoy.sqlite'))
    expect(obter_config(antigo, 'workspace_caminho')).toBe(origem)
    antigo.close()
  })

  it('Falha na conferência apaga a cópia e mantém a origem', () => {
    const banco = criar_workspace(origem, ['alfa'])
    const destino = path.join(raiz, 'destino')
    const erro = erro_de(() =>
      mover_workspace(banco, origem, destino, {
        conferir: () => {
          throw new Error('contagem de arquivos divergente')
        },
      }),
    )
    banco.close()
    expect(erro.mensagem).toMatch(/não foi possível mover/i)
    expect(erro.sugestao).toBeTruthy()
    expect(existsSync(destino)).toBe(false)
    expect(existsSync(path.join(origem, 'projetos', 'alfa', 'cena_1', 'imagem.png'))).toBe(true)
    expect(existsSync(path.join(origem, 'gangoy.sqlite'))).toBe(true)
  })

  it('destino ocupado é recusado com 409 e nada é copiado', () => {
    const banco = criar_workspace(origem, ['alfa'])
    const destino = path.join(raiz, 'ocupado')
    mkdirSync(destino)
    writeFileSync(path.join(destino, 'qualquer.txt'), 'x')
    const erro = erro_de(() => mover_workspace(banco, origem, destino))
    banco.close()
    expect(erro.status).toBe(409)
    expect(erro.sugestao).toMatch(/vazia/i)
    expect(existsSync(path.join(destino, 'gangoy.sqlite'))).toBe(false)
    expect(existsSync(path.join(destino, 'qualquer.txt'))).toBe(true)
  })
})

describe('abrir_workspace', () => {
  it('Abrir workspace de outra máquina', () => {
    const banco = criar_workspace(origem, ['alfa'])
    banco.close()
    const copia = path.join(raiz, 'copia')
    cpSync(origem, copia, { recursive: true })
    const antes = readFileSync(path.join(copia, 'gangoy.sqlite'))

    expect(abrir_workspace(copia)).toEqual({ caminho: copia })
    expect(() => validar_workspace_existente(copia)).not.toThrow()
    expect(readFileSync(path.join(copia, 'gangoy.sqlite'))).toEqual(antes)
    expect(existsSync(path.join(origem, 'gangoy.sqlite'))).toBe(true)
    expect(existsSync(path.join(copia, 'projetos', 'alfa', 'cena_1', 'imagem.png'))).toBe(true)
  })

  it('pasta sem banco é recusada com 422', () => {
    const vazia = path.join(raiz, 'vazia')
    mkdirSync(vazia)
    const erro = erro_de(() => abrir_workspace(vazia))
    expect(erro.status).toBe(422)
    expect(erro.mensagem).toMatch(/gangoy\.sqlite/)
    expect(erro.sugestao).toBeTruthy()
  })

  it('banco sem a tabela projetos é recusado com 422', () => {
    const dir = path.join(raiz, 'sem_tabela')
    mkdirSync(dir)
    const banco = new DatabaseSync(path.join(dir, 'gangoy.sqlite'))
    banco.exec('CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT)')
    banco.close()
    const erro = erro_de(() => abrir_workspace(dir))
    expect(erro.status).toBe(422)
    expect(erro.mensagem).toMatch(/projetos/)
  })

  it('arquivo que não é SQLite é recusado com 422', () => {
    const dir = path.join(raiz, 'lixo')
    mkdirSync(dir)
    writeFileSync(path.join(dir, 'gangoy.sqlite'), 'isto não é um banco')
    expect(erro_de(() => abrir_workspace(dir)).status).toBe(422)
  })
})
