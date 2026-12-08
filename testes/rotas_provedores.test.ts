// configuracao-provedores · 1.3 · Rotas de provedores (design D5; spec configuracao-provedores,
// cenários "Resposta mascarada", "Campo secreto em branco não apaga", "Remover credencial",
// "Falha de cifra", "Resultados do teste", "Sem chave", "Salvar credenciais do YouTube").
// Sempre com `cifra_falsa()` (nunca PowerShell) e cliente ElevenLabs falso (nunca rede).
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { fonte_sistema } from '../backend/modulos/perfil_recursos'
import { cifra_falsa, type CifraSegredos } from '../backend/modulos/segredos'
import type { ClienteHttp, RespostaHttp } from '../backend/modulos/elevenlabs'
import type { ProvedorListadoApi, RespostaTesteConexao } from '../compartilhado/contratos/provedores'

let inst: InstanciaServidor | null = null
let dir = ''

afterEach(async () => {
  await inst?.parar()
  inst = null
  if (dir) rmSync(dir, { recursive: true, force: true })
})

const CHAVE = 'sk_teste_123456abcd'

async function subir(opcoes: { cifra?: CifraSegredos; cliente?: ClienteHttp } = {}): Promise<string> {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-provedores-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    ffmpeg: async () => { throw new Error('ffmpeg não deve ser chamado') },
    deps_voz: { cliente_eleven: opcoes.cliente ?? (async () => { throw new Error('rede não deveria ser chamada') }) },
    cifra_segredos: opcoes.cifra ?? cifra_falsa(),
  })
  await inst.iniciar()
  return `http://127.0.0.1:${inst.porta}`
}

async function listar(base: string): Promise<{ texto: string; lista: ProvedorListadoApi[] }> {
  const res = await fetch(`${base}/api/provedores`)
  expect(res.status).toBe(200)
  const texto = await res.text()
  return { texto, lista: JSON.parse(texto) as ProvedorListadoApi[] }
}

function campo(lista: ProvedorListadoApi[], prov: string, id: string) {
  const c = lista.find((p) => p.id === prov)?.campos.find((x) => x.id === id)
  if (!c) throw new Error(`campo ${prov}.${id} ausente`)
  return c
}

function put(base: string, prov: string, corpo: unknown): Promise<Response> {
  return fetch(`${base}/api/provedores/${prov}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
}

function testar(base: string): Promise<Response> {
  return fetch(`${base}/api/provedores/elevenlabs/testar`, { method: 'POST' })
}

function resposta_json(status: number, corpo: unknown): RespostaHttp {
  return { ok: status >= 200 && status < 300, status, json: async () => corpo, arrayBuffer: async () => new ArrayBuffer(0) }
}

describe('GET/PUT/DELETE /api/provedores', () => {
  it('sem nada salvo: chave e credenciais do YouTube não configuradas, conta não conectada', async () => {
    const base = await subir()
    const { lista } = await listar(base)
    expect(lista.map((p) => p.id)).toEqual(['elevenlabs', 'youtube'])
    expect(campo(lista, 'elevenlabs', 'api_key')).toMatchObject({ configurado: false, origem: 'nenhuma' })
    expect(campo(lista, 'elevenlabs', 'api_key').final).toBeUndefined()
    expect(campo(lista, 'youtube', 'client_id').configurado).toBe(false)
    expect(campo(lista, 'youtube', 'client_secret').configurado).toBe(false)
    expect(lista.find((p) => p.id === 'youtube')?.conta).toBe('Conta não conectada')
  })

  it('PUT da chave: GET traz só o final abcd, nunca a chave inteira', async () => {
    const base = await subir()
    const res = await put(base, 'elevenlabs', { api_key: CHAVE })
    expect(res.status).toBe(200)
    const corpo_put = await res.text()
    expect(corpo_put).not.toContain(CHAVE)
    expect((JSON.parse(corpo_put) as ProvedorListadoApi).id).toBe('elevenlabs')
    const { texto, lista } = await listar(base)
    expect(texto).not.toContain(CHAVE)
    expect(campo(lista, 'elevenlabs', 'api_key')).toMatchObject({ configurado: true, origem: 'banco', final: 'abcd' })
  })

  it('PUT com chave em branco e cota nova mantém a chave e muda a cota', async () => {
    const base = await subir()
    await put(base, 'elevenlabs', { api_key: CHAVE })
    const res = await put(base, 'elevenlabs', { api_key: '', cota_creditos_mensal: 30000 })
    expect(res.status).toBe(200)
    const { lista } = await listar(base)
    expect(campo(lista, 'elevenlabs', 'api_key')).toMatchObject({ configurado: true, final: 'abcd' })
    expect(campo(lista, 'elevenlabs', 'cota_creditos_mensal')).toMatchObject({ valor: 30000, origem: 'banco' })
  })

  it('PUT com número inválido → 400 em pt-BR e nada é gravado', async () => {
    const base = await subir()
    const res = await put(base, 'elevenlabs', { api_key: CHAVE, cambio_brl: 0 })
    expect(res.status).toBe(400)
    const corpo = (await res.json()) as { erro: string }
    expect(corpo.erro).toMatch(/maior que zero/)
    const { lista } = await listar(base)
    expect(campo(lista, 'elevenlabs', 'api_key').configurado).toBe(false)
  })

  it('PUT com corpo que não é objeto de campos → 400', async () => {
    const base = await subir()
    const res = await put(base, 'elevenlabs', { cota_creditos_mensal: true })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { erro: string }).erro).toBeTruthy()
  })

  it('DELETE da chave volta a não configurado', async () => {
    const base = await subir()
    await put(base, 'elevenlabs', { api_key: CHAVE })
    const res = await fetch(`${base}/api/provedores/elevenlabs/api_key`, { method: 'DELETE' })
    expect(res.status).toBe(200)
    const { lista } = await listar(base)
    expect(campo(lista, 'elevenlabs', 'api_key')).toMatchObject({ configurado: false, origem: 'nenhuma' })
  })

  it('provedor ou campo desconhecido → 404', async () => {
    const base = await subir()
    expect((await put(base, 'nao_existe', { x: '1' })).status).toBe(404)
    expect((await fetch(`${base}/api/provedores/nao_existe/x`, { method: 'DELETE' })).status).toBe(404)
    expect((await fetch(`${base}/api/provedores/elevenlabs/nao_existe`, { method: 'DELETE' })).status).toBe(404)
  })

  it('cifra que falha → 500 em pt-BR sem a chave no corpo, nada gravado', async () => {
    const cifra: CifraSegredos = {
      cifrar: async (t) => { throw new Error(`falhou ao cifrar ${t}`) },
      decifrar: async () => { throw new Error('falhou') },
    }
    const base = await subir({ cifra })
    const res = await put(base, 'elevenlabs', { api_key: CHAVE, cota_creditos_mensal: 5 })
    expect(res.status).toBe(500)
    const texto = await res.text()
    expect(texto).not.toContain(CHAVE)
    expect((JSON.parse(texto) as { erro: string }).erro).toMatch(/cifrar/)
    const { lista } = await listar(base)
    expect(campo(lista, 'elevenlabs', 'api_key').configurado).toBe(false)
    expect(campo(lista, 'elevenlabs', 'cota_creditos_mensal').origem).not.toBe('banco')
  })

  it('YouTube: Client ID inteiro, Client Secret só o final e conta não conectada', async () => {
    const base = await subir()
    const res = await put(base, 'youtube', { client_id: 'meu-client-id.apps', client_secret: 'segredo_youtube_wxyz' })
    expect(res.status).toBe(200)
    const prov = (await res.json()) as ProvedorListadoApi
    expect(prov.conta).toBe('Conta não conectada')
    const { texto, lista } = await listar(base)
    expect(texto).not.toContain('segredo_youtube_wxyz')
    expect(campo(lista, 'youtube', 'client_id')).toMatchObject({ configurado: true, valor: 'meu-client-id.apps' })
    expect(campo(lista, 'youtube', 'client_secret')).toMatchObject({ configurado: true, final: 'wxyz' })
    expect(campo(lista, 'youtube', 'client_secret').valor).toBeUndefined()
  })
})

describe('POST /api/provedores/elevenlabs/testar', () => {
  it('ok: devolve a contagem de vozes, com a chave salva', async () => {
    const chaves: (string | undefined)[] = []
    const cliente: ClienteHttp = async (_url, init) => {
      chaves.push(init.headers?.['xi-api-key'])
      return resposta_json(200, { voices: [{ voice_id: 'a', name: 'A' }, { voice_id: 'b', name: 'B' }] })
    }
    const base = await subir({ cliente })
    await put(base, 'elevenlabs', { api_key: CHAVE })
    const res = await testar(base)
    expect(res.status).toBe(200)
    expect((await res.json()) as RespostaTesteConexao).toEqual({ ok: true, mensagem: 'Conexão ok', vozes: 2 })
    expect(chaves).toEqual([CHAVE])
  })

  it('401 → "Chave inválida"', async () => {
    const base = await subir({ cliente: async () => resposta_json(401, { detail: CHAVE }) })
    await put(base, 'elevenlabs', { api_key: CHAVE })
    const res = await testar(base)
    expect(res.status).toBe(200)
    const texto = await res.text()
    expect(texto).not.toContain(CHAVE)
    expect(JSON.parse(texto)).toEqual({ ok: false, mensagem: 'Chave inválida' })
  })

  it('erro de rede → "Sem conexão com o ElevenLabs"', async () => {
    const base = await subir({ cliente: async () => { throw new TypeError('fetch failed') } })
    await put(base, 'elevenlabs', { api_key: CHAVE })
    const res = await testar(base)
    expect((await res.json()) as RespostaTesteConexao).toEqual({ ok: false, mensagem: 'Sem conexão com o ElevenLabs' })
  })

  it('sem chave → "Chave não configurada" sem chamar o cliente', async () => {
    const chamadas: string[] = []
    const base = await subir({ cliente: async (url) => { chamadas.push(url); throw new Error('não deveria chamar') } })
    const res = await testar(base)
    expect(res.status).toBe(200)
    expect((await res.json()) as RespostaTesteConexao).toEqual({ ok: false, mensagem: 'Chave não configurada' })
    expect(chamadas).toEqual([])
  })
})
