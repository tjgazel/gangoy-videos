// voz-provedores · 1.3 · Adaptador ElevenLabs (spec voz-tts — 'Síntese pelo provedor
// ElevenLabs'; design D2, D3 e D8). O cliente HTTP é injetado: nenhum teste toca a rede.
// A chave nunca aparece em erro ou resposta; sem chave, o provedor fica indisponível e o
// catálogo avisa, sem chamada HTTP.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { carregar_config } from '../backend/config'
import {
  AVISO_ELEVEN_SEM_CHAVE,
  listar_vozes_elevenlabs,
  provedor_eleven,
  sintetizar_elevenlabs,
  type ClienteHttp,
  type RequisicaoHttp,
} from '../backend/modulos/elevenlabs'
import { catalogo_vozes } from '../backend/modulos/provedores_voz'

const CHAVE = 'chave-secreta-do-teste'
const URL_VOZES = 'https://api.elevenlabs.io/v1/voices'

const pastas: string[] = []

function pasta_temporaria(): string {
  const pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-eleven-'))
  pastas.push(pasta)
  return pasta
}

afterEach(() => {
  for (const pasta of pastas.splice(0)) rmSync(pasta, { recursive: true, force: true })
})

function cliente_json(corpo: unknown, status = 200): ClienteHttp {
  return vi.fn(async () => new Response(JSON.stringify(corpo), { status }))
}

describe('listar_vozes_elevenlabs', () => {
  it('mapeia id, nome, idioma, gênero, faixa e origem de cada categoria', async () => {
    const cliente = cliente_json({
      voices: [
        { voice_id: 'abc123', name: 'Ana', category: 'premade', labels: { language: 'pt-BR', gender: 'female', age: 'middle_aged' } },
        { voice_id: 'clone_1', name: 'Clonada', category: 'cloned', labels: { language: 'pt', gender: 'male', age: 'young' } },
        { voice_id: 'gen_1', name: 'Gerada', category: 'generated', labels: { gender: 'neutral', age: 'child' } },
        { voice_id: 'pro_1', name: 'Profissional', category: 'professional', labels: { age: 'old' } },
        { voice_id: 'outra', name: 'Outra', category: 'desconhecida', labels: { age: 'teen' } },
      ],
    })

    const vozes = await listar_vozes_elevenlabs(cliente, CHAVE)

    expect(cliente).toHaveBeenCalledTimes(1)
    const [url, init] = vi.mocked(cliente).mock.calls[0]
    expect(url).toBe(URL_VOZES)
    expect(init?.method).toBe('GET')
    expect(init?.headers?.['xi-api-key']).toBe(CHAVE)
    expect(vozes).toEqual([
      { id: 'abc123', nome: 'Ana', idioma: 'pt-BR', genero: 'feminino', faixa_etaria: 'adulto', origem: 'original' },
      // FaixaEtaria do app tem só crianca/adulto/idoso; 'young' cai em adulto.
      { id: 'clone_1', nome: 'Clonada', idioma: 'pt', genero: 'masculino', faixa_etaria: 'adulto', origem: 'clonada' },
      { id: 'gen_1', nome: 'Gerada', idioma: null, genero: null, faixa_etaria: 'crianca', origem: 'design' },
      { id: 'pro_1', nome: 'Profissional', idioma: null, genero: null, faixa_etaria: 'idoso', origem: 'design' },
      { id: 'outra', nome: 'Outra', idioma: null, genero: null, faixa_etaria: null, origem: 'original' },
    ])
  })

  it('erro 401 vira mensagem pt-BR sanitizada, sem a chave nem o corpo bruto', async () => {
    const cliente = vi.fn(async () =>
      new Response(JSON.stringify({ detail: { message: `invalid key ${CHAVE}` } }), { status: 401 }),
    ) as ClienteHttp

    let erro: Error | null = null
    try {
      await listar_vozes_elevenlabs(cliente, CHAVE)
    } catch (e: unknown) {
      erro = e as Error
    }

    expect(erro).toBeInstanceOf(Error)
    expect(erro?.message).toMatch(/401/)
    expect(erro?.message).not.toContain(CHAVE)
    expect(erro?.message).not.toContain('invalid key')
  })
})

describe('sintetizar_elevenlabs', () => {
  it('envia texto, voice_id, modelo e header, e grava o MP3 cru em saida', async () => {
    const bytes = new Uint8Array([0x49, 0x44, 0x33, 0x04])
    const cliente = vi.fn(async () => new Response(bytes, { status: 200 })) as ClienteHttp
    const saida = path.join(pasta_temporaria(), 'audio.mp3')

    const r = await sintetizar_elevenlabs(cliente, {
      chave: CHAVE,
      voice_id: 'abc123',
      texto: 'Olá, esta é a minha voz.',
      modelo: 'eleven_multilingual_v2',
      saida,
    })

    expect(r).toEqual({ ok: true })
    const [url, init] = vi.mocked(cliente).mock.calls[0]
    expect(url).toBe('https://api.elevenlabs.io/v1/text-to-speech/abc123?output_format=mp3_44100_128')
    expect(init?.method).toBe('POST')
    expect(init?.headers?.['xi-api-key']).toBe(CHAVE)
    expect(init?.headers?.['Content-Type']).toBe('application/json')
    expect(JSON.parse(String(init?.body))).toEqual({ text: 'Olá, esta é a minha voz.', model_id: 'eleven_multilingual_v2' })
    expect(readFileSync(saida)).toEqual(Buffer.from(bytes))
  })

  it('erro 401 devolve ok:false com status em pt-BR, sem a chave', async () => {
    const cliente = vi.fn(async () =>
      new Response(JSON.stringify({ detail: { message: `invalid key ${CHAVE}` } }), { status: 401 }),
    ) as ClienteHttp
    const saida = path.join(pasta_temporaria(), 'audio.mp3')

    const r = await sintetizar_elevenlabs(cliente, {
      chave: CHAVE,
      voice_id: 'abc123',
      texto: 'Teste',
      modelo: 'eleven_multilingual_v2',
      saida,
    })

    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/401/)
    expect(`${r.erro} ${r.sugestao}`).not.toContain(CHAVE)
    expect(`${r.erro} ${r.sugestao}`).not.toContain('invalid key')
  })

  it('cancelamento (AbortError) vira erro pt-BR e não grava áudio', async () => {
    const controle = new AbortController()
    const saida = path.join(pasta_temporaria(), 'audio.mp3')
    let sinal_recebido: AbortSignal | undefined
    const cliente: ClienteHttp = async (_url: string, init: RequisicaoHttp) => {
      sinal_recebido = init.signal
      controle.abort()
      throw new DOMException('cancelado', 'AbortError')
    }

    const r = await sintetizar_elevenlabs(cliente, {
      chave: CHAVE,
      voice_id: 'abc123',
      texto: 'Teste',
      modelo: 'eleven_multilingual_v2',
      saida,
      sinal: controle.signal,
    })

    expect(sinal_recebido).toBeInstanceOf(AbortSignal)
    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/cancelad/i)
    expect(() => readFileSync(saida)).toThrow()
  })
})

describe('provedor_eleven', () => {
  it('sem chave: listar devolve [] sem chamada HTTP e o catálogo avisa', async () => {
    const cliente = vi.fn(async () => new Response('{}')) as ClienteHttp
    const provedor = provedor_eleven(null, cliente)

    expect(provedor.nome).toBe('eleven')
    expect(provedor.custo_creditos_por_caractere).toBe(1)
    expect(provedor.modelo_padrao).toBe('eleven_multilingual_v2')
    await expect(provedor.listar()).resolves.toEqual([])
    expect(cliente).not.toHaveBeenCalled()

    const { vozes, avisos } = await catalogo_vozes([provedor])
    expect(vozes).toEqual([])
    expect(avisos).toContain(AVISO_ELEVEN_SEM_CHAVE)
    expect(AVISO_ELEVEN_SEM_CHAVE).toMatch(/ELEVENLABS_API_KEY/)
  })
})

describe('carregar_config', () => {
  it('lê ELEVENLABS_API_KEY do ambiente injetado; ausente vira null', () => {
    expect(carregar_config({ ELEVENLABS_API_KEY: CHAVE }, process.cwd()).elevenlabs_api_key).toBe(CHAVE)
    expect(carregar_config({}, process.cwd()).elevenlabs_api_key).toBeNull()
  })
})
