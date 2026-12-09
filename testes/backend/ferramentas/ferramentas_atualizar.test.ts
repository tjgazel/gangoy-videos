// permissoes-ferramentas · 6.2: `versao_disponivel` no GET /api/ferramentas e a ação
// POST /api/ferramentas/:nome/atualizar (instalador com `forcar: true`). Sem rede nem
// binário real: probes, instalador e checador de versões são injetados.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { ProbesFerramentas } from '../../../backend/ferramentas/ferramentas'
import { URL_FFMPEG, type DepsInstalarFerramentas } from '../../../backend/ferramentas/instalar_ferramentas'

const probes_presentes: ProbesFerramentas = {
  ffmpeg_binario: () => 'C:\ferramentas\ffmpeg\bin\ffmpeg.exe',
  ollama_version: async () => null,
  python_binario: () => 'C:\ferramentas\python\python.exe',
  comfyui_saude: async () => false,
  comfyui_repo_presente: async () => true,
  comfyui_deps_ok: async () => true,
  comfyui_torch_cuda: async () => false,
}

describe('permissoes-ferramentas 6.2: versão disponível e atualizar', () => {
  let dir: string
  let inst: InstanciaServidor
  const baixados: string[] = []
  const pacotes: { pacotes: string[]; opcoes: string[] }[] = []

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'gangoy-atualizar-'))
    baixados.length = 0
    pacotes.length = 0
    const deps_instalar: DepsInstalarFerramentas = {
      baixar: async (url) => {
        baixados.push(url)
        throw new Error('parou aqui (sem rede no teste)')
      },
      extrair: async () => {},
      habilitar_pip: async () => {},
      pip_instalar_requisitos: async () => {},
      pip_instalar_pacotes: async (p, o) => {
        pacotes.push({ pacotes: p, opcoes: [...o] })
      },
      garantir_path_comfyui: async () => {},
    }
    inst = criar_servidor({
      caminho_banco: path.join(dir, 'b.sqlite'),
      porta: 0,
      probes: probes_presentes,
      deps_instalar,
      checador_versoes: {
        versao_disponivel: async (nome) => (nome === 'ffmpeg' ? '9.1' : undefined),
        versao_instalada: async (nome) => ({ ffmpeg: '9.0.2', python: '3.12.10', comfyui: '0.45.0', ollama: '9.9.9' } as Record<string, string>)[nome],
      },
    })
    await inst.iniciar()
  })
  afterEach(async () => {
    await inst.parar()
    await rm(dir, { recursive: true, force: true })
  })

  const base = (): string => `http://127.0.0.1:${inst.porta}`

  it('GET /api/ferramentas anexa versao_disponivel só onde há versão nova', async () => {
    const { ferramentas } = (await (await fetch(`${base()}/api/ferramentas`)).json()) as {
      ferramentas: { nome: string; versao_disponivel?: string }[]
    }
    expect(ferramentas.find((f) => f.nome === 'ffmpeg')?.versao_disponivel).toBe('9.1')
    expect(ferramentas.find((f) => f.nome === 'comfyui')?.versao_disponivel).toBeUndefined()
  })

  it('GET /api/ferramentas mostra a versão instalada; a do Ollama vem do próprio Ollama', async () => {
    const { ferramentas } = (await (await fetch(`${base()}/api/ferramentas`)).json()) as {
      ferramentas: { nome: string; versao: string | null }[]
    }
    const versao = (nome: string) => ferramentas.find((f) => f.nome === nome)?.versao
    expect(versao('ffmpeg')).toBe('9.0.2')
    expect(versao('python')).toBe('3.12.10')
    expect(versao('comfyui')).toBe('0.45.0')
    expect(versao('ollama')).not.toBe('9.9.9')
  })

  it('POST :nome/verificar também anexa versao_disponivel', async () => {
    const r = await fetch(`${base()}/api/ferramentas/ffmpeg/verificar`, { method: 'POST' })
    const { ferramenta } = (await r.json()) as { ferramenta: { versao_disponivel?: string } }
    expect(ferramenta.versao_disponivel).toBe('9.1')
  })

  it('POST :nome/atualizar chama o instalador mesmo com a ferramenta presente (forcar)', async () => {
    await fetch(`${base()}/api/ferramentas/ffmpeg/atualizar`, { method: 'POST' })
    expect(baixados).toEqual([URL_FFMPEG])
  })

  // vozes-padrao · 3.5 · Kokoro fora do painel: o backend recusa com 400, sem pip.
  it('POST kokoro/instalar e kokoro/atualizar respondem 400 sem rodar o pip', async () => {
    for (const acao of ['instalar', 'atualizar']) {
      const r = await fetch(`${base()}/api/ferramentas/kokoro/${acao}`, { method: 'POST' })
      expect(r.status).toBe(400)
    }
    expect(pacotes).toEqual([])
  })

  it('POST atualizar com nome desconhecido responde 400', async () => {
    const r = await fetch(`${base()}/api/ferramentas/gpt/atualizar`, { method: 'POST' })
    expect(r.status).toBe(400)
  })
})
