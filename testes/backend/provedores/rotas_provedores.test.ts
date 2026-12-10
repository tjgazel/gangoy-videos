// configuracao-provedores · 1.3 · Rotas de provedores (design D5; spec configuracao-provedores,
// cenários "Resposta mascarada", "Campo secreto em branco não apaga", "Remover credencial",
// "Falha de cifra", "Salvar credenciais do YouTube"). Sempre com `cifra_falsa()` (nunca PowerShell).
// vozes-padrao · 3.2 · O ElevenLabs saiu: só o YouTube e a rota de teste deixou de existir.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { cifra_falsa, type CifraSegredos } from '../../../backend/provedores/segredos'
import type { ProvedorListadoApi } from '../../../compartilhado/contratos/provedores'

let inst: InstanciaServidor | null = null
let dir = ''

afterEach(async () => {
  await inst?.parar()
  inst = null
  if (dir) rmSync(dir, { recursive: true, force: true })
})

const SEGREDO = 'segredo_youtube_wxyz'

async function subir(opcoes: { cifra?: CifraSegredos } = {}): Promise<string> {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-provedores-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    ffmpeg: async () => { throw new Error('ffmpeg não deve ser chamado') },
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

describe('GET/PUT/DELETE /api/provedores', () => {
  it('sem nada salvo: só o YouTube, não configurado e conta não conectada', async () => {
    const base = await subir()
    const { lista } = await listar(base)
    expect(lista.map((p) => p.id)).toEqual(['youtube'])
    expect(campo(lista, 'youtube', 'client_id').configurado).toBe(false)
    expect(campo(lista, 'youtube', 'client_secret')).toMatchObject({ configurado: false, origem: 'nenhuma' })
    expect(campo(lista, 'youtube', 'client_secret').final).toBeUndefined()
    expect(lista.find((p) => p.id === 'youtube')?.conta).toBe('Conta não conectada')
  })

  it('YouTube: Client ID inteiro, Client Secret só o final e conta não conectada', async () => {
    const base = await subir()
    const res = await put(base, 'youtube', { client_id: 'meu-client-id.apps', client_secret: SEGREDO })
    expect(res.status).toBe(200)
    const corpo_put = await res.text()
    expect(corpo_put).not.toContain(SEGREDO)
    expect((JSON.parse(corpo_put) as ProvedorListadoApi).conta).toBe('Conta não conectada')
    const { texto, lista } = await listar(base)
    expect(texto).not.toContain(SEGREDO)
    expect(campo(lista, 'youtube', 'client_id')).toMatchObject({ configurado: true, valor: 'meu-client-id.apps' })
    expect(campo(lista, 'youtube', 'client_secret')).toMatchObject({ configurado: true, origem: 'banco', final: 'wxyz' })
    expect(campo(lista, 'youtube', 'client_secret').valor).toBeUndefined()
  })

  it('API key salva aparece mascarada e o cartão diz, em separado, o estado da chave e do OAuth', async () => {
    const base = await subir()
    const chave = 'AIzaTeste_1234567890wxyz'
    expect((await listar(base)).lista[0].credenciais).toEqual({ api_key: false, oauth: false })
    const res = await put(base, 'youtube', { api_key: chave })
    expect(res.status).toBe(200)
    const corpo = await res.text()
    expect(corpo).not.toContain(chave)
    expect((JSON.parse(corpo) as ProvedorListadoApi).credenciais).toEqual({ api_key: true, oauth: false })
    const { lista } = await listar(base)
    expect(campo(lista, 'youtube', 'api_key')).toMatchObject({ configurado: true, origem: 'banco', final: 'wxyz' })
    await put(base, 'youtube', { client_id: 'id-1', client_secret: SEGREDO })
    expect((await listar(base)).lista[0].credenciais).toEqual({ api_key: true, oauth: true })
  })

  it('PUT com segredo em branco e Client ID novo mantém o segredo e muda o Client ID', async () => {
    const base = await subir()
    await put(base, 'youtube', { client_id: 'id-1', client_secret: SEGREDO })
    const res = await put(base, 'youtube', { client_id: 'id-2', client_secret: '' })
    expect(res.status).toBe(200)
    const { lista } = await listar(base)
    expect(campo(lista, 'youtube', 'client_secret')).toMatchObject({ configurado: true, final: 'wxyz' })
    expect(campo(lista, 'youtube', 'client_id')).toMatchObject({ valor: 'id-2', origem: 'banco' })
  })

  it('PUT com corpo que não é objeto de campos → 400', async () => {
    const base = await subir()
    const res = await put(base, 'youtube', { client_id: true })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { erro: string }).erro).toBeTruthy()
  })

  it('DELETE do segredo volta a não configurado', async () => {
    const base = await subir()
    await put(base, 'youtube', { client_secret: SEGREDO })
    const res = await fetch(`${base}/api/provedores/youtube/client_secret`, { method: 'DELETE' })
    expect(res.status).toBe(200)
    const { lista } = await listar(base)
    expect(campo(lista, 'youtube', 'client_secret')).toMatchObject({ configurado: false, origem: 'nenhuma' })
  })

  it('provedor ou campo desconhecido → 404 (o ElevenLabs inclusive)', async () => {
    const base = await subir()
    expect((await put(base, 'nao_existe', { x: '1' })).status).toBe(404)
    expect((await put(base, 'elevenlabs', { api_key: 'x' })).status).toBe(404)
    expect((await fetch(`${base}/api/provedores/nao_existe/x`, { method: 'DELETE' })).status).toBe(404)
    expect((await fetch(`${base}/api/provedores/youtube/nao_existe`, { method: 'DELETE' })).status).toBe(404)
  })

  it('a rota de teste do ElevenLabs não existe mais', async () => {
    const base = await subir()
    const res = await fetch(`${base}/api/provedores/elevenlabs/testar`, { method: 'POST' })
    expect(res.status).toBe(404)
  })

  it('cifra que falha → 500 em pt-BR sem o segredo no corpo, nada gravado', async () => {
    const cifra: CifraSegredos = {
      cifrar: async (t) => { throw new Error(`falhou ao cifrar ${t}`) },
      decifrar: async () => { throw new Error('falhou') },
    }
    const base = await subir({ cifra })
    const res = await put(base, 'youtube', { client_id: 'meu-id', client_secret: SEGREDO })
    expect(res.status).toBe(500)
    const texto = await res.text()
    expect(texto).not.toContain(SEGREDO)
    expect((JSON.parse(texto) as { erro: string }).erro).toMatch(/cifrar/)
    const { lista } = await listar(base)
    expect(campo(lista, 'youtube', 'client_secret').configurado).toBe(false)
    expect(campo(lista, 'youtube', 'client_id').origem).not.toBe('banco')
  })
})
