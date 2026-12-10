// descobrir-canais · 2.4 · POST /api/provedores/youtube/testar (spec configuracao-provedores,
// "Teste da API key"). A YouTube Data API é sempre simulada pelo `fetch` injetado.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { cifra_falsa } from '../../../backend/provedores/segredos'

let inst: InstanciaServidor | null = null
let dir = ''

afterEach(async () => {
  await inst?.parar()
  inst = null
  if (dir) rmSync(dir, { recursive: true, force: true })
})

const CHAVE = 'AIzaTeste_1234567890wxyz'

interface Chamada { url: string; chave: string | null }

async function subir(env: Record<string, string>, responder: () => { status: number; corpo: unknown } | 'rede') {
  const chamadas: Chamada[] = []
  const fetch_youtube = (async (entrada: unknown, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), chave: new Headers(init?.headers).get('x-goog-api-key') })
    const r = responder()
    if (r === 'rede') throw new Error(`falha ${CHAVE}`)
    return new Response(JSON.stringify(r.corpo), { status: r.status })
  }) as typeof fetch
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-testar-'))
  const caminho_banco = path.join(dir, 'teste.sqlite')
  inst = criar_servidor({
    caminho_banco,
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    ffmpeg: async () => { throw new Error('ffmpeg não deve ser chamado') },
    cifra_segredos: cifra_falsa(),
    env_provedores: env,
    deps_youtube_api: { fetch: fetch_youtube },
  })
  await inst.iniciar()
  return { base: `http://127.0.0.1:${inst.porta}`, chamadas, caminho_banco }
}

const salvar_chave = (base: string) =>
  fetch(`${base}/api/provedores/youtube`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: CHAVE }),
  })

const testar = (base: string) => fetch(`${base}/api/provedores/youtube/testar`, { method: 'POST' })

function consumo_do_dia(caminho: string): { buscas: number; unidades: number; esgotada: boolean } | null {
  const banco = new DatabaseSync(caminho, { readOnly: true })
  try {
    const linha = banco.prepare("SELECT valor FROM config WHERE chave = 'youtube_cota'").get() as { valor: string } | undefined
    return linha ? (JSON.parse(linha.valor) as { buscas: number; unidades: number; esgotada: boolean }) : null
  } finally {
    banco.close()
  }
}

const erro_google = (status: number, reason: string) => ({ status, corpo: { error: { code: status, errors: [{ reason }] } } })

describe('POST /api/provedores/youtube/testar', () => {
  it('chave válida: { ok: true } e o consumo do dia sobe 1 unidade', async () => {
    const { base, chamadas, caminho_banco } = await subir({}, () => ({ status: 200, corpo: { items: [] } }))
    await salvar_chave(base)
    const res = await testar(base)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].chave).toBe(CHAVE)
    expect(consumo_do_dia(caminho_banco)).toMatchObject({ buscas: 0, unidades: 1 })
  })

  it('usa a chave do ambiente quando não há chave salva', async () => {
    const { base, chamadas } = await subir({ YOUTUBE_API_KEY: CHAVE }, () => ({ status: 200, corpo: { items: [] } }))
    expect(await (await testar(base)).json()).toEqual({ ok: true })
    expect(chamadas[0].chave).toBe(CHAVE)
  })

  it('chave recusada: ok false, mensagem e sugestão que cita o modal, sem a chave', async () => {
    const { base } = await subir({}, () => erro_google(400, 'keyInvalid'))
    await salvar_chave(base)
    const res = await testar(base)
    expect(res.status).toBe(200)
    const texto = await res.text()
    expect(texto).not.toContain(CHAVE)
    const corpo = JSON.parse(texto) as { ok: boolean; erro: string; sugestao: string }
    expect(corpo.ok).toBe(false)
    expect(corpo.erro).toBe('A chave foi recusada pelo YouTube.')
    expect(corpo.sugestao).toMatch(/modal/)
  })

  it('API não ativada no projeto: ok false com a mensagem em pt-BR', async () => {
    const { base } = await subir({}, () => erro_google(403, 'accessNotConfigured'))
    await salvar_chave(base)
    const corpo = (await (await testar(base)).json()) as { ok: boolean; erro: string }
    expect(corpo).toMatchObject({ ok: false })
    expect(corpo.erro).toMatch(/não está ativada/)
  })

  it('cota esgotada: ok false e o dia fica marcado como esgotado', async () => {
    const { base, caminho_banco } = await subir({}, () => erro_google(403, 'quotaExceeded'))
    await salvar_chave(base)
    const corpo = (await (await testar(base)).json()) as { ok: boolean; erro: string }
    expect(corpo).toMatchObject({ ok: false })
    expect(corpo.erro).toMatch(/cota/)
    expect(consumo_do_dia(caminho_banco)?.esgotada).toBe(true)
  })

  it('falha de rede: ok false sem a chave na resposta', async () => {
    const { base } = await subir({}, () => 'rede')
    await salvar_chave(base)
    const res = await testar(base)
    const texto = await res.text()
    expect(texto).not.toContain(CHAVE)
    expect(JSON.parse(texto)).toMatchObject({ ok: false })
  })

  it('sem chave salva nem variável de ambiente: 409 e nenhuma chamada', async () => {
    const { base, chamadas } = await subir({}, () => ({ status: 200, corpo: {} }))
    const res = await testar(base)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toBe('Cadastre a API key do YouTube em Configurações.')
    expect(chamadas).toHaveLength(0)
  })
})
