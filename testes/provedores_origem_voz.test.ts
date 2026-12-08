// configuracao-provedores · 1.4 · Catálogo, síntese e custo do ElevenLabs leem a origem única
// (banco → ambiente → padrão, design D4), sem reiniciar. Servidor real com cifra falsa, ambiente
// injetado (`env_provedores`) e cliente HTTP do ElevenLabs falso: nada vai à rede nem ao DPAPI.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { fonte_sistema } from '../backend/modulos/perfil_recursos'
import { cifra_falsa } from '../backend/modulos/segredos'
import { definir_origem_eleven, sintetizar } from '../backend/modulos/servico_tts'
import { criar_projeto } from '../backend/modulos/projetos'
import type { ClienteHttp } from '../backend/modulos/elevenlabs'
import type { CustoVoz } from '../backend/modulos/consumo_voz'

let inst: InstanciaServidor | null = null
let dir = ''

afterEach(async () => {
  await inst?.parar()
  inst = null
  definir_origem_eleven(null)
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = ''
})

// Cliente falso: registra a chave recebida; lista uma voz e devolve bytes de MP3 na síntese.
function cliente_falso(chaves: (string | undefined)[]): ClienteHttp {
  return async (url, init) => {
    chaves.push(init.headers?.['xi-api-key'])
    return {
      ok: true,
      status: 200,
      json: async () => (/\/voices$/.test(url) ? { voices: [{ voice_id: 'abc123', name: 'Ana' }] } : {}),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    }
  }
}

async function subir(env: Record<string, string | undefined>, cliente_eleven: ClienteHttp): Promise<string> {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-origem-voz-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    ffmpeg: async () => { throw new Error('ffmpeg não deve ser chamado') },
    deps_voz: { listar_vozes: async () => [], cliente_eleven },
    cifra_segredos: cifra_falsa(),
    env_provedores: env,
  })
  await inst.iniciar()
  return `http://127.0.0.1:${inst.porta}`
}

const salvar = (base: string, campos: Record<string, unknown>): Promise<Response> =>
  fetch(`${base}/api/provedores/elevenlabs`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(campos),
  })

describe('configuracao-provedores 1.4 — voz e custo leem a origem única', () => {
  it('catálogo: a chave salva no banco vence a do ambiente, sem reiniciar', async () => {
    const chaves: (string | undefined)[] = []
    const base = await subir({ ELEVENLABS_API_KEY: 'chave-do-ambiente' }, cliente_falso(chaves))
    await fetch(`${base}/api/vozes`)
    expect(chaves).toEqual(['chave-do-ambiente'])
    expect((await salvar(base, { api_key: 'chave-do-banco' })).status).toBe(200)
    const corpo = (await (await fetch(`${base}/api/vozes`)).json()) as { vozes: { id: string }[] }
    expect(chaves).toEqual(['chave-do-ambiente', 'chave-do-banco'])
    expect(corpo.vozes.map((v) => v.id)).toContain('eleven/abc123')
  })

  it('custo: alterar a cota via PUT vale na chamada seguinte', async () => {
    const base = await subir({}, cliente_falso([]))
    const p = criar_projeto(inst!.banco, {
      titulo: 'Custo', descricao: 'd', modelo: 'm', estilo: null, resolucao: '720p', duracao_cena_s: 5,
      num_cenas: 1, modo_voz: 'narrado', voz_narrador: 'pf_dora', checkpoint: null, provedor_elenco: 'local',
    })
    const custo = async () => ((await (await fetch(`${base}/api/projetos/${p.id}/voz/custo`)).json()) as CustoVoz)
    expect((await custo()).cota.creditos).toBe(10000)
    expect((await salvar(base, { cota_creditos_mensal: 2500 })).status).toBe(200)
    expect((await custo()).cota.creditos).toBe(2500)
  })

  it('síntese ElevenLabs: usa a chave do banco (e o cliente do servidor) sem passar `eleven`', async () => {
    const chaves: (string | undefined)[] = []
    const base = await subir({ ELEVENLABS_API_KEY: 'chave-do-ambiente' }, cliente_falso(chaves))
    expect((await salvar(base, { api_key: 'chave-do-banco' })).status).toBe(200)
    const pasta = path.join(dir, 'cena')
    mkdirSync(pasta, { recursive: true })
    const saida = path.join(pasta, 'audio.wav')
    const ffmpeg = async (args: string[]) => { writeFileSync(args[args.length - 1], 'RIFF') }
    const r = await sintetizar({ texto: 'Olá', voz: 'eleven/abc123', saida, pesos: '' }, undefined, undefined, ffmpeg)
    expect(r.ok).toBe(true)
    expect(chaves).toEqual(['chave-do-banco'])
  })
})
