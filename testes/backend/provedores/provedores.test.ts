// configuracao-provedores · 1.2 · Tabela, registro e resolução do valor salvo.
// vozes-padrao · 3.2 · O ElevenLabs saiu: o único provedor do registro é o YouTube.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { cifra_falsa, type CifraSegredos } from '../../../backend/provedores/segredos'
import { criar_repo_provedores, REGISTRO_PROVEDORES } from '../../../backend/provedores/provedores'

const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
const SEGREDO = 'segredo_123456abcd'

let banco: DatabaseSync

beforeEach(() => {
  banco = abrir_banco(':memory:', { dir_migrations: DIR_MIGRATIONS, log: () => {} })
})
afterEach(() => banco.close())

// Cifra espiã: conta chamadas e pode falhar ao cifrar.
function cifra_espia(falhar_cifrar = false) {
  const base = cifra_falsa()
  const contagem = { cifrar: 0, decifrar: 0 }
  const cifra: CifraSegredos = {
    async cifrar(texto) {
      contagem.cifrar++
      if (falhar_cifrar) throw new Error('falha simulada')
      return base.cifrar(texto)
    },
    async decifrar(cifrado) {
      contagem.decifrar++
      return base.decifrar(cifrado)
    },
  }
  return { cifra, contagem }
}

function linhas(): { provedor: string; campo: string; valor: string; secreto: number }[] {
  return banco.prepare('SELECT provedor, campo, valor, secreto FROM provedores').all() as never
}

describe('migration 033', () => {
  it('cria a tabela provedores', () => {
    expect(linhas()).toEqual([])
  })
})

describe('registro', () => {
  it('tem só o YouTube, com os campos esperados', () => {
    expect(REGISTRO_PROVEDORES.map((p) => p.id)).toEqual(['youtube'])
    const youtube = REGISTRO_PROVEDORES.find((p) => p.id === 'youtube')!
    expect(youtube.campos.map((c) => [c.id, c.tipo])).toEqual([
      ['client_id', 'texto'],
      ['client_secret', 'segredo'],
      ['api_key', 'segredo'],
    ])
  })
})

describe('API key do YouTube', () => {
  const CHAVE = 'AIzaTeste_1234567890wxyz'

  it('salva cifrada, mascarada na listagem e sem o texto puro no banco', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await repo.salvar('youtube', { api_key: CHAVE })
    const campo = (await repo.listar())[0].campos.find((c) => c.id === 'api_key')!
    expect(campo).toMatchObject({ configurado: true, origem: 'banco', final: 'wxyz' })
    expect(JSON.stringify(campo)).not.toContain(CHAVE)
    const linha = linhas().find((l) => l.campo === 'api_key')!
    expect(linha.secreto).toBe(1)
    expect(linha.valor).not.toContain(CHAVE)
    expect(await repo.valor('youtube', 'api_key')).toEqual({ valor: CHAVE, origem: 'banco' })
  })

  it('sem chave salva, usa YOUTUBE_API_KEY com a origem ambiente', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: { YOUTUBE_API_KEY: CHAVE } })
    expect(await repo.valor('youtube', 'api_key')).toEqual({ valor: CHAVE, origem: 'ambiente' })
    const campo = (await repo.listar())[0].campos.find((c) => c.id === 'api_key')!
    expect(campo).toMatchObject({ configurado: true, origem: 'ambiente', final: 'wxyz' })
  })
})

describe('resolução', () => {
  it('sem nada salvo: nenhuma; salvo: banco; remover volta a nenhuma', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    expect(await repo.valor('youtube', 'client_id')).toEqual({ valor: null, origem: 'nenhuma' })
    await repo.salvar('youtube', { client_id: '  meu-id  ', client_secret: SEGREDO })
    expect(await repo.valor('youtube', 'client_id')).toEqual({ valor: 'meu-id', origem: 'banco' })
    expect(await repo.valor('youtube', 'client_secret')).toEqual({ valor: SEGREDO, origem: 'banco' })
    repo.remover('youtube', 'client_secret')
    expect(await repo.valor('youtube', 'client_secret')).toEqual({ valor: null, origem: 'nenhuma' })
  })
})

describe('segredos', () => {
  it('a linha no banco não contém o segredo puro e decifra de volta', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await repo.salvar('youtube', { client_secret: SEGREDO })
    const linha = linhas().find((l) => l.campo === 'client_secret')!
    expect(linha.secreto).toBe(1)
    expect(linha.valor).not.toContain(SEGREDO)
    expect(await cifra_falsa().decifrar(linha.valor)).toBe(SEGREDO)
  })

  it('segredo em branco, null ou ausente mantém o atual', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await repo.salvar('youtube', { client_secret: SEGREDO, client_id: 'a' })
    await repo.salvar('youtube', { client_secret: '  ', client_id: 'b' })
    await repo.salvar('youtube', { client_secret: null })
    await repo.salvar('youtube', {})
    expect(await repo.valor('youtube', 'client_secret')).toEqual({ valor: SEGREDO, origem: 'banco' })
    expect(await repo.valor('youtube', 'client_id')).toEqual({ valor: 'b', origem: 'banco' })
  })

  it('cache de decifra: uma decifra por valor, invalidado ao salvar e remover', async () => {
    const { cifra, contagem } = cifra_espia()
    const repo = criar_repo_provedores({ banco, cifra, env: {} })
    await repo.salvar('youtube', { client_secret: SEGREDO })
    await repo.valor('youtube', 'client_secret')
    await repo.valor('youtube', 'client_secret')
    expect(contagem.decifrar).toBe(1)

    await repo.salvar('youtube', { client_secret: 'segredo_novo_9999' })
    expect(await repo.valor('youtube', 'client_secret')).toEqual({ valor: 'segredo_novo_9999', origem: 'banco' })
    expect(contagem.decifrar).toBe(2)

    repo.remover('youtube', 'client_secret')
    expect(await repo.valor('youtube', 'client_secret')).toEqual({ valor: null, origem: 'nenhuma' })
  })

  it('falha de cifra lança erro pt-BR e não grava nada da chamada', async () => {
    const { cifra } = cifra_espia(true)
    const repo = criar_repo_provedores({ banco, cifra, env: {} })
    await expect(repo.salvar('youtube', { client_id: 'meu-id', client_secret: SEGREDO })).rejects.toThrow(
      /Não foi possível cifrar/,
    )
    expect(linhas()).toEqual([])
  })

  it('falha ao decifrar devolve erro sem lançar', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    banco
      .prepare('INSERT INTO provedores (provedor, campo, valor, secreto, atualizado_em) VALUES (?, ?, ?, 1, 0)')
      .run('youtube', 'client_secret', 'lixo')
    expect(await repo.valor('youtube', 'client_secret')).toEqual({
      valor: null,
      origem: 'banco',
      erro: 'Erro ao ler a chave, salve de novo',
    })
  })
})

describe('validação', () => {
  it('campo ou provedor desconhecido dá erro pt-BR (o ElevenLabs inclusive)', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await expect(repo.salvar('youtube', { inexistente: 'x' })).rejects.toThrow(/Campo desconhecido/)
    await expect(repo.salvar('elevenlabs', { api_key: 'x' })).rejects.toThrow(/Provedor desconhecido/)
    expect(linhas()).toEqual([])
  })
})

describe('listar', () => {
  it('não contém o segredo inteiro e traz final e origem', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await repo.salvar('youtube', { client_id: 'meu-id', client_secret: SEGREDO })
    const lista = await repo.listar()
    expect(JSON.stringify(lista)).not.toContain(SEGREDO)
    expect(lista.map((p) => p.id)).toEqual(['youtube'])
    const youtube = lista[0]
    expect(youtube.campos.find((c) => c.id === 'client_id')).toMatchObject({ valor: 'meu-id', origem: 'banco', configurado: true })
    const segredo = youtube.campos.find((c) => c.id === 'client_secret')!
    expect(segredo).toMatchObject({ rotulo: 'Client Secret', tipo: 'segredo', configurado: true, origem: 'banco', final: 'abcd' })
    expect(segredo).not.toHaveProperty('valor')
  })
})
