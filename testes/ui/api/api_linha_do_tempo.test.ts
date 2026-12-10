// narracao-primeiro · 7.1 · Cliente da API da linha do tempo do episódio e da transcrição das falas.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ajustar_linha_do_tempo,
  montar_linha_do_tempo,
  obter_linha_do_tempo,
  transcrever_falas,
} from '@/api_linha_do_tempo'
import { ErroApi } from '@/api'

const BASE = 'http://127.0.0.1:8787'

const linha = {
  versao: 1, fps: 30, largura: 1920, altura: 1080, duracao_s: 4,
  estilo_legenda: { fonte: 'Inter', cor_texto: '#fff', cor_destaque: '#f5b700', posicao: 'baixo', max_palavras: 4 },
  trilhas: [{ id: 'c', tipo: 'cenas', itens: [{ id: 'i1', cena_id: 'c1', inicio_s: 0, fim_s: 4, visual: { tipo: 'espera', numero: 1 } }] }],
}
const resposta = { linha_do_tempo: linha, ajustes: { cortes: [] }, desatualizada: false, pendencias: [] }

function mockar_fetch(corpo: unknown, status: number) {
  const f = vi.fn(async () => ({ ok: status < 400, status, statusText: '', json: async () => corpo }))
  vi.stubGlobal('fetch', f)
  return f
}
afterEach(() => vi.unstubAllGlobals())

describe('obter_linha_do_tempo', () => {
  it('faz GET na rota do episódio e valida a resposta pelo contrato', async () => {
    vi.stubGlobal('window', {})
    const f = mockar_fetch(resposta, 200)
    await expect(obter_linha_do_tempo('p1', 2)).resolves.toEqual(resposta)
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe(`${BASE}/api/projetos/p1/episodios/2/linha-do-tempo`)
  })

  it('devolve null quando o episódio ainda não tem linha do tempo (404)', async () => {
    vi.stubGlobal('window', {})
    mockar_fetch({ erro: 'Sem linha do tempo.', sugestao: 'Monte.' }, 404)
    await expect(obter_linha_do_tempo('p1', 1)).resolves.toBeNull()
  })

  it('recusa resposta fora do contrato com mensagem em português', async () => {
    vi.stubGlobal('window', {})
    mockar_fetch({ ...resposta, linha_do_tempo: { ...linha, versao: 2 } }, 200)
    await expect(obter_linha_do_tempo('p1', 1)).rejects.toThrow(/linha do tempo/i)
  })
})

describe('montar_linha_do_tempo', () => {
  it('faz POST sem corpo e devolve a resposta', async () => {
    vi.stubGlobal('window', {})
    const f = mockar_fetch(resposta, 200)
    await expect(montar_linha_do_tempo('p1', 1)).resolves.toEqual(resposta)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/episodios/1/linha-do-tempo`)
    expect(init.method).toBe('POST')
    expect(init.body).toBeUndefined()
  })

  it('no 422 lança ErroApi com a sugestão e uma linha por cena pendente', async () => {
    vi.stubGlobal('window', {})
    mockar_fetch(
      { erro: 'Há cenas pendentes.', sugestao: 'Gere a voz.', problemas: [{ cena_id: 'c2', numero: 2, motivo: 'Cena 2: falta a voz.' }] },
      422,
    )
    const e = await montar_linha_do_tempo('p1', 1).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ErroApi)
    expect((e as ErroApi).message).toBe('Há cenas pendentes.')
    expect((e as ErroApi).sugestao).toBe('Gere a voz.')
    expect((e as ErroApi).problemas).toEqual([{ campo: 'cena_2', mensagem: 'Cena 2: falta a voz.' }])
  })
})

describe('ajustar_linha_do_tempo', () => {
  it('faz PATCH com os cortes e valida a resposta', async () => {
    vi.stubGlobal('window', {})
    const f = mockar_fetch(resposta, 200)
    const patch = { cortes: [{ cena_a: 'c1', cena_b: 'c2', deslocamento_s: -0.5 }] }
    await expect(ajustar_linha_do_tempo('p1', 1, patch)).resolves.toEqual(resposta)
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe(JSON.stringify(patch))
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })

  it('no 422 (corte fora do limite) lança ErroApi com a mensagem do servidor', async () => {
    vi.stubGlobal('window', {})
    mockar_fetch({ erro: 'O corte só pode mover até 1,5 s.', sugestao: 'Use um valor menor.' }, 422)
    await expect(ajustar_linha_do_tempo('p1', 1, { cortes: [] })).rejects.toThrow('O corte só pode mover até 1,5 s.')
  })
})

describe('transcrever_falas', () => {
  it('faz POST em /api/voz/:id/palavras e devolve os jobs', async () => {
    vi.stubGlobal('window', {})
    const f = mockar_fetch({ jobs: [{ id: 'j1', referencia: 'palavras:p1:cena_2' }] }, 202)
    await expect(transcrever_falas('p1')).resolves.toEqual({ jobs: [{ id: 'j1', referencia: 'palavras:p1:cena_2' }] })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/voz/p1/palavras`)
    expect(init.method).toBe('POST')
  })
})
