// voz-provedores · 1.2 (lacuna) · GET /api/vozes com os dois provedores (spec voz-tts, cenários
// "Catálogo com os dois provedores" e "Provedor ausente"). O cliente HTTP do ElevenLabs é falso:
// nada vai à rede.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { fonte_sistema } from '../backend/modulos/perfil_recursos'
import { AVISO_ELEVEN_SEM_CHAVE, type ClienteHttp } from '../backend/modulos/elevenlabs'

let inst: InstanciaServidor | null = null
let dir = ''

afterEach(async () => {
  await inst?.parar()
  inst = null
  if (dir) rmSync(dir, { recursive: true, force: true })
})

async function subir(chave: string | null, cliente_eleven?: ClienteHttp): Promise<string> {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-vozes-catalogo-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    ffmpeg: async () => { throw new Error('ffmpeg não deve ser chamado') },
    deps_voz: {
      listar_vozes: async () => [{ id: 'pf_dora', nome: 'Dora' }],
      cliente_eleven,
    },
    config: { elevenlabs_api_key: chave },
  })
  await inst.iniciar()
  return `http://127.0.0.1:${inst.porta}`
}

type Corpo = { vozes: Array<Record<string, unknown>>; avisos: string[] }

describe('GET /api/vozes com Kokoro e ElevenLabs', () => {
  it('sem chave: 200 só com as vozes Kokoro e o aviso do ElevenLabs, sem chamar a rede', async () => {
    const chamadas: string[] = []
    const base = await subir(null, async (url) => { chamadas.push(url); throw new Error('não deveria chamar') })
    const res = await fetch(`${base}/api/vozes`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as Corpo
    // O Kokoro também devolve os ajustes de tom/velocidade de pf_dora; nenhuma voz da nuvem.
    expect(corpo.vozes.map((v) => v.id)).toContain('kokoro/pf_dora')
    expect(corpo.vozes.every((v) => v.provedor === 'kokoro' && String(v.id).startsWith('kokoro/'))).toBe(true)
    expect(corpo.avisos).toEqual([AVISO_ELEVEN_SEM_CHAVE])
    expect(chamadas).toEqual([])
  })

  it('com chave e cliente falso: traz kokoro/pf_dora e eleven/abc123 com os metadados', async () => {
    const chaves: (string | undefined)[] = []
    const cliente: ClienteHttp = async (url, init) => {
      chaves.push(init.headers?.['xi-api-key'])
      expect(url).toMatch(/\/voices$/)
      return {
        ok: true,
        status: 200,
        json: async () => ({
          voices: [{ voice_id: 'abc123', name: 'Ana', category: 'cloned', labels: { language: 'pt-BR', gender: 'female', age: 'young' } }],
        }),
        arrayBuffer: async () => new ArrayBuffer(0),
      }
    }
    const base = await subir('chave-de-teste', cliente)
    const corpo = (await (await fetch(`${base}/api/vozes`)).json()) as Corpo
    expect(corpo.avisos).toEqual([])
    expect(chaves).toEqual(['chave-de-teste'])
    const ids = corpo.vozes.map((v) => v.id)
    expect(ids).toContain('kokoro/pf_dora')
    expect(ids.filter((id) => String(id).startsWith('eleven/'))).toEqual(['eleven/abc123'])
    expect(corpo.vozes.find((v) => v.id === 'eleven/abc123')).toEqual(expect.objectContaining({
      provedor: 'eleven', voice_id: 'abc123', nome: 'Ana', idioma: 'pt-BR', genero: 'feminino', origem: 'clonada',
      custo_creditos_por_caractere: 1,
    }))
  })
})
