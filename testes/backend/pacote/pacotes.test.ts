// pacote-publicacao · 1.3 · Repositório do pacote (spec pacote-episodio: "Pacote do episódio", "Pacote apagado com o
// episódio" e "Edição do pacote").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_pacotes, type Pacotes } from '../../../backend/pacote/pacotes'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'
import type { RespostaIaPacote } from '../../../compartilhado/contratos/pacote'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let banco: DatabaseSync
let repo: Pacotes

const gerado = (sufixo = ''): RespostaIaPacote => ({
  titulos: ['Título um' + sufixo + ' aqui', 'Título dois' + sufixo + ' aqui', 'Título três' + sufixo + ' aqui', 'Título quatro' + sufixo + ' aqui', 'Título cinco' + sufixo + ' aqui'],
  promessa: 'Promessa' + sufixo,
  capa: { conceito: 'Conceito' + sufixo, texto: 'TEXTO' + sufixo, prompt: 'prompt' + sufixo },
})

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'pacotes-'))
  banco = abrir_banco(path.join(dir, 'g.sqlite'), { dir_migrations: DIR_MIGRATIONS, log: () => {} })
  banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'S', 1, 1, ?, ?)").run(canal_semente(banco), formato_json_padrao_teste())
  banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'Episódio 1', 'R1'), ('p1', 2, 'Episódio 2', 'R2')").run()
  let t = 100
  repo = criar_pacotes({ banco, agora: () => ++t })
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const titulo_do_episodio = (n: number) => (banco.prepare('SELECT titulo FROM episodios WHERE projeto_id = ? AND numero = ?').get('p1', n) as { titulo: string }).titulo

describe('repositório de pacotes', () => {
  it('ler sem linha devolve estado sem e pacote nulo', () => {
    expect(repo.ler('p1', 1)).toEqual({ estado: 'sem', pacote: null })
  })

  it('gravar o gerado cria o rascunho com título nulo', () => {
    repo.gravar_gerado('p1', 1, gerado())
    const { estado, pacote } = repo.ler('p1', 1)
    expect(estado).toBe('rascunho')
    expect(pacote).toMatchObject({ titulo: null, aprovado_em: null, promessa: 'Promessa', capa_conceito: 'Conceito', capa_texto: 'TEXTO', capa_prompt: 'prompt', descricao: '', tags: [], capa_variacao: 0 })
    expect(pacote!.titulos).toHaveLength(5)
  })

  it('gravar de novo sobre pacote aprovado desfaz a aprovação, mantém descrição e tags e não mexe no título do episódio', () => {
    repo.gravar_gerado('p1', 1, gerado())
    repo.editar('p1', 1, { titulo: 'Título um aqui', descricao: 'Descrição', tags: ['a', 'b'] })
    banco.prepare("UPDATE pacotes SET aprovado_em = 5, capa_assinatura = 'x' WHERE projeto_id = 'p1' AND numero = 1").run()
    repo.gravar_gerado('p1', 1, gerado(' novo'))
    const { estado, pacote } = repo.ler('p1', 1)
    expect(estado).toBe('rascunho')
    expect(pacote).toMatchObject({ titulo: null, aprovado_em: null, descricao: 'Descrição', tags: ['a', 'b'], promessa: 'Promessa novo', capa_assinatura: 'x' })
    expect(pacote!.titulos[0]).toContain('novo')
  })

  it('editar um subconjunto grava só esses campos e não desfaz a aprovação', () => {
    repo.gravar_gerado('p1', 1, gerado())
    banco.prepare("UPDATE pacotes SET aprovado_em = 5, titulo = 'Título um aqui' WHERE projeto_id = 'p1'").run()
    const antes = repo.ler('p1', 1).pacote!
    const depois = repo.editar('p1', 1, { promessa: 'Outra promessa', capa_texto: 'NOVO' })
    expect(depois.estado).toBe('aprovado')
    expect(depois.pacote).toMatchObject({ ...antes, atualizado_em: depois.pacote!.atualizado_em, promessa: 'Outra promessa', capa_texto: 'NOVO', aprovado_em: 5 })
    expect(depois.pacote!.atualizado_em).toBeGreaterThan(antes.atualizado_em)
  })

  it('título fora das variações entra na lista e o rascunho não muda o título do episódio', () => {
    repo.gravar_gerado('p1', 1, gerado())
    const { pacote } = repo.editar('p1', 1, { titulo: 'Escrito à mão' })
    expect(pacote!.titulo).toBe('Escrito à mão')
    expect(pacote!.titulos).toContain('Escrito à mão')
    expect(pacote!.titulos).toHaveLength(5)
    expect(repo.ler('p1', 1).estado).toBe('rascunho')
    expect(titulo_do_episodio(1)).toBe('Episódio 1')
  })

  it('título que já está na lista não duplica', () => {
    repo.gravar_gerado('p1', 1, gerado())
    const { pacote } = repo.editar('p1', 1, { titulo: 'Título dois aqui' })
    expect(pacote!.titulos).toHaveLength(5)
    expect(pacote!.titulos.filter((t) => t === 'Título dois aqui')).toHaveLength(1)
  })

  it('editar cria o pacote como rascunho quando não existe', () => {
    const { estado, pacote } = repo.editar('p1', 2, { promessa: 'Só a promessa' })
    expect(estado).toBe('rascunho')
    expect(pacote).toMatchObject({ promessa: 'Só a promessa', titulo: null, titulos: [], tags: [] })
  })

  it('episódio inexistente dá 404', () => {
    expect(() => repo.editar('p1', 9, { promessa: 'x' })).toThrow(expect.objectContaining({ status: 404 }))
    expect(() => repo.gravar_gerado('p1', 9, gerado())).toThrow(expect.objectContaining({ status: 404 }))
  })

  it('titulo nulo ou vazio em pacote aprovado é recusado (409) sem gravar nada', () => {
    repo.gravar_gerado('p1', 1, gerado())
    banco.prepare("UPDATE pacotes SET aprovado_em = 5, titulo = 'Título um aqui' WHERE projeto_id = 'p1'").run()
    expect(() => repo.editar('p1', 1, { titulo: null, promessa: 'Nova' })).toThrow(expect.objectContaining({ status: 409 }))
    expect(() => repo.editar('p1', 1, { titulo: '' })).toThrow(expect.objectContaining({ status: 409 }))
    expect(repo.ler('p1', 1).pacote).toMatchObject({ titulo: 'Título um aqui', promessa: 'Promessa' })
  })

  it('editar o título de pacote aprovado grava também o título do episódio', () => {
    repo.gravar_gerado('p1', 1, gerado())
    banco.prepare("UPDATE pacotes SET aprovado_em = 5, titulo = 'Título um aqui' WHERE projeto_id = 'p1'").run()
    repo.editar('p1', 1, { titulo: 'Novo título' })
    expect(titulo_do_episodio(1)).toBe('Novo título')
  })

  it('plano novo apaga o pacote; resumo editado mantém', () => {
    repo.gravar_gerado('p1', 1, gerado())
    repo.gravar_gerado('p1', 2, gerado())
    banco.prepare("UPDATE episodios SET resumo = 'Outro resumo' WHERE projeto_id = 'p1' AND numero = 1").run()
    expect(repo.ler('p1', 1).estado).toBe('rascunho')
    banco.prepare("DELETE FROM episodios WHERE projeto_id = 'p1'").run()
    expect(repo.ler('p1', 1)).toEqual({ estado: 'sem', pacote: null })
    expect(repo.ler('p1', 2).estado).toBe('sem')
  })
})
