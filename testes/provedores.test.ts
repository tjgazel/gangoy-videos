// configuracao-provedores · 1.2 · Tabela, registro e resolução banco → ambiente → padrão.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../backend/banco'
import { cifra_falsa, type CifraSegredos } from '../backend/modulos/segredos'
import { criar_repo_provedores, REGISTRO_PROVEDORES } from '../backend/modulos/provedores'

const DIR_MIGRATIONS = path.join(__dirname, '..', 'banco', 'migrations')
const CHAVE = 'sk_teste_123456abcd'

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
  it('tem ElevenLabs e YouTube com os campos esperados', () => {
    const eleven = REGISTRO_PROVEDORES.find((p) => p.id === 'elevenlabs')!
    expect(eleven.secao).toBe('voz_ia')
    expect(eleven.campos.map((c) => c.id)).toEqual(['api_key', 'cota_creditos_mensal', 'preco_credito_usd', 'cambio_brl'])
    const youtube = REGISTRO_PROVEDORES.find((p) => p.id === 'youtube')!
    expect(youtube.campos.map((c) => [c.id, c.tipo])).toEqual([
      ['client_id', 'texto'],
      ['client_secret', 'segredo'],
    ])
  })
})

describe('resolução banco → ambiente → padrão', () => {
  it('precedência e origem', async () => {
    const env: Record<string, string | undefined> = {}
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env })

    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: null, origem: 'nenhuma' })
    expect(await repo.valor('elevenlabs', 'cota_creditos_mensal')).toEqual({ valor: 10000, origem: 'padrao' })

    env.ELEVENLABS_API_KEY = '  chave_env  '
    env.ELEVENLABS_COTA_CREDITOS = '500'
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: 'chave_env', origem: 'ambiente' })
    expect(await repo.valor('elevenlabs', 'cota_creditos_mensal')).toEqual({ valor: 500, origem: 'ambiente' })

    await repo.salvar('elevenlabs', { api_key: CHAVE, cota_creditos_mensal: 2000 })
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: CHAVE, origem: 'banco' })
    expect(await repo.valor('elevenlabs', 'cota_creditos_mensal')).toEqual({ valor: 2000, origem: 'banco' })
  })

  it('ambiente vazio ou só espaços conta como indefinido', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: { ELEVENLABS_API_KEY: '   ' } })
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: null, origem: 'nenhuma' })
  })

  it('lê o ambiente a cada chamada', async () => {
    const env: Record<string, string | undefined> = { ELEVENLABS_CAMBIO_BRL: '5' }
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env })
    expect((await repo.config_eleven()).elevenlabs_cambio_brl).toBe(5)
    env.ELEVENLABS_CAMBIO_BRL = '6'
    expect((await repo.config_eleven()).elevenlabs_cambio_brl).toBe(6)
  })

  it('remover volta ao ambiente', async () => {
    const env = { ELEVENLABS_API_KEY: 'chave_env' }
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env })
    await repo.salvar('elevenlabs', { api_key: CHAVE })
    repo.remover('elevenlabs', 'api_key')
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: 'chave_env', origem: 'ambiente' })
  })
})

describe('segredos', () => {
  it('a linha no banco não contém o segredo puro e decifra de volta', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await repo.salvar('elevenlabs', { api_key: CHAVE })
    const linha = linhas().find((l) => l.campo === 'api_key')!
    expect(linha.secreto).toBe(1)
    expect(linha.valor).not.toContain(CHAVE)
    expect(await cifra_falsa().decifrar(linha.valor)).toBe(CHAVE)
  })

  it('segredo em branco, null ou ausente mantém o atual', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await repo.salvar('elevenlabs', { api_key: CHAVE, cota_creditos_mensal: 100 })
    await repo.salvar('elevenlabs', { api_key: '  ', cota_creditos_mensal: 200 })
    await repo.salvar('elevenlabs', { api_key: null })
    await repo.salvar('elevenlabs', {})
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: CHAVE, origem: 'banco' })
    expect(await repo.valor('elevenlabs', 'cota_creditos_mensal')).toEqual({ valor: 200, origem: 'banco' })
  })

  it('cache de decifra: uma decifra por valor, invalidado ao salvar e remover', async () => {
    const { cifra, contagem } = cifra_espia()
    const repo = criar_repo_provedores({ banco, cifra, env: {} })
    await repo.salvar('elevenlabs', { api_key: CHAVE })
    await repo.valor('elevenlabs', 'api_key')
    await repo.valor('elevenlabs', 'api_key')
    expect(contagem.decifrar).toBe(1)

    await repo.salvar('elevenlabs', { api_key: 'sk_nova_9999' })
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: 'sk_nova_9999', origem: 'banco' })
    expect(contagem.decifrar).toBe(2)

    repo.remover('elevenlabs', 'api_key')
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({ valor: null, origem: 'nenhuma' })
  })

  it('falha de cifra lança erro pt-BR e não grava nada da chamada', async () => {
    const { cifra } = cifra_espia(true)
    const repo = criar_repo_provedores({ banco, cifra, env: {} })
    await expect(repo.salvar('elevenlabs', { cota_creditos_mensal: 300, api_key: CHAVE })).rejects.toThrow(
      /Não foi possível cifrar/,
    )
    expect(linhas()).toEqual([])
  })

  it('falha ao decifrar devolve erro sem lançar', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    banco
      .prepare('INSERT INTO provedores (provedor, campo, valor, secreto, atualizado_em) VALUES (?, ?, ?, 1, 0)')
      .run('elevenlabs', 'api_key', 'lixo')
    expect(await repo.valor('elevenlabs', 'api_key')).toEqual({
      valor: null,
      origem: 'banco',
      erro: 'Erro ao ler a chave, salve de novo',
    })
  })
})

describe('validação', () => {
  it('campo ou provedor desconhecido dá erro pt-BR', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await expect(repo.salvar('elevenlabs', { inexistente: 'x' })).rejects.toThrow(/Campo desconhecido/)
    await expect(repo.salvar('nada', { api_key: 'x' })).rejects.toThrow(/Provedor desconhecido/)
    expect(linhas()).toEqual([])
  })

  it('número inválido dá erro pt-BR e não grava', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    await expect(repo.salvar('elevenlabs', { cota_creditos_mensal: -1 })).rejects.toThrow(/número/)
    await expect(repo.salvar('elevenlabs', { preco_credito_usd: 'abc' })).rejects.toThrow(/número/)
    await expect(repo.salvar('elevenlabs', { cambio_brl: 0 })).rejects.toThrow(/maior que zero/)
    await expect(repo.salvar('elevenlabs', { cota_creditos_mensal: Infinity })).rejects.toThrow(/número/)
    expect(linhas()).toEqual([])
  })
})

describe('listar', () => {
  it('não contém o segredo inteiro e traz final e origem', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: { ELEVENLABS_COTA_CREDITOS: '700' } })
    await repo.salvar('elevenlabs', { api_key: CHAVE })
    await repo.salvar('youtube', { client_id: 'meu-id' })
    const lista = await repo.listar()
    expect(JSON.stringify(lista)).not.toContain(CHAVE)

    const eleven = lista.find((p) => p.id === 'elevenlabs')!
    expect(eleven.nome).toBe('ElevenLabs')
    const chave = eleven.campos.find((c) => c.id === 'api_key')!
    expect(chave).toMatchObject({ rotulo: 'Chave da API', tipo: 'segredo', configurado: true, origem: 'banco', final: 'abcd' })
    expect(chave).not.toHaveProperty('valor')
    expect(eleven.campos.find((c) => c.id === 'cota_creditos_mensal')).toMatchObject({
      configurado: true,
      origem: 'ambiente',
      valor: 700,
    })
    expect(eleven.campos.find((c) => c.id === 'preco_credito_usd')).toMatchObject({ configurado: false, origem: 'padrao', valor: 0 })

    const youtube = lista.find((p) => p.id === 'youtube')!
    expect(youtube.campos.find((c) => c.id === 'client_id')).toMatchObject({ valor: 'meu-id', origem: 'banco' })
    expect(youtube.campos.find((c) => c.id === 'client_secret')).toMatchObject({ configurado: false, origem: 'nenhuma' })
  })
})

describe('config_eleven', () => {
  it('devolve o formato de Config', async () => {
    const repo = criar_repo_provedores({ banco, cifra: cifra_falsa(), env: {} })
    expect(await repo.config_eleven()).toEqual({
      elevenlabs_api_key: null,
      elevenlabs_cota_creditos_mensal: 10000,
      elevenlabs_preco_credito_usd: 0,
      elevenlabs_cambio_brl: 1,
    })
    await repo.salvar('elevenlabs', { api_key: CHAVE, preco_credito_usd: '0.0003', cambio_brl: 5.5 })
    expect(await repo.config_eleven()).toEqual({
      elevenlabs_api_key: CHAVE,
      elevenlabs_cota_creditos_mensal: 10000,
      elevenlabs_preco_credito_usd: 0.0003,
      elevenlabs_cambio_brl: 5.5,
    })
  })
})
