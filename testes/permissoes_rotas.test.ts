// permissao-na-origem · 1.3 · Checagem única ligada ao workspace e às ferramentas (executor falso, sem icacls real).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor } from '../backend/servidor'
import type { ProbesFerramentas } from '../backend/modulos/ferramentas'
import type { DepsPermissoes } from '../backend/modulos/permissoes'

let dir: string
let ws: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-permrotas-'))
  ws = path.join(dir, 'ws')
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const probes: ProbesFerramentas = {
  ffmpeg_binario: () => 'ffmpeg.exe',
  ollama_version: async () => null,
  python_binario: () => 'python.exe',
  comfyui_saude: async () => false,
  comfyui_repo_presente: async () => false,
  comfyui_deps_ok: async () => false,
  kokoro_presente: async () => false,
  comfyui_torch_cuda: async () => false,
}

function deps_falsas(negar = false) {
  const chamadas: string[] = []
  const deps: DepsPermissoes = {
    plataforma: 'win32',
    pasta_app: path.join(dir, 'app'),
    binarios: () => ({ ffmpeg: 'ffmpeg.exe', python: 'python.exe' }),
    executar: async (binario, args) => {
      chamadas.push(binario)
      if (binario === 'icacls') throw new Error('icacls real não pode rodar nos testes')
      if (negar) return { codigo: 1, saida: 'Permission denied' }
      const alvo = binario === 'ffmpeg.exe' ? args[args.length - 1] : /open\(r'([^']+)'/.exec(args[1])![1]
      writeFileSync(alvo, 'x')
      return { codigo: 0, saida: '' }
    },
  }
  return { deps, chamadas }
}

async function com_servidor(fn: (base: string, chamadas: string[]) => Promise<void>, negar = false) {
  const { deps, chamadas } = deps_falsas(negar)
  const inst = criar_servidor({ caminho_banco: path.join(dir, 'a.sqlite'), porta: 0, probes, deps_permissoes: deps })
  await inst.iniciar()
  try {
    await fn(`http://127.0.0.1:${inst.porta}`, chamadas)
  } finally {
    await inst.parar()
  }
}

const enviar = (url: string, metodo: string, corpo?: unknown) =>
  fetch(url, { method: metodo, headers: { 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })

describe('checagem de gravação nas rotas', () => {
  it('PUT /api/workspace traz gravacao', async () => {
    await com_servidor(async (base) => {
      const r = await enviar(`${base}/api/workspace`, 'PUT', { caminho: ws })
      expect(r.status).toBe(200)
      const corpo = (await r.json()) as { pronto: boolean; gravacao: { estado: string } }
      expect(corpo.pronto).toBe(true)
      expect(corpo.gravacao.estado).toBe('ok')
    })
  })

  it('PUT /api/workspace sem permissão: gravacao falhou com o comando icacls, sem executá-lo', async () => {
    await com_servidor(async (base, chamadas) => {
      const r = await enviar(`${base}/api/workspace`, 'PUT', { caminho: ws })
      const corpo = (await r.json()) as { gravacao: { estado: string; sugestao?: string } }
      expect(corpo.gravacao.estado).toBe('falhou')
      expect(corpo.gravacao.sugestao).toContain('/setintegritylevel "(OI)(CI)M"')
      expect(chamadas).not.toContain('icacls')
    }, true)
  })

  it('GET /api/ferramentas traz gravacao único no topo, sem gravacao por ferramenta', async () => {
    await com_servidor(async (base) => {
      await enviar(`${base}/api/workspace`, 'PUT', { caminho: ws })
      const corpo = (await (await fetch(`${base}/api/ferramentas`)).json()) as {
        gravacao: { estado: string }
        ferramentas: Record<string, unknown>[]
      }
      expect(corpo.gravacao.estado).toBe('ok')
      expect(corpo.ferramentas.length).toBeGreaterThan(0)
      for (const f of corpo.ferramentas) expect(f).not.toHaveProperty('gravacao')
    })
  })

  it('POST verificar traz gravacao no topo da resposta', async () => {
    await com_servidor(async (base) => {
      await enviar(`${base}/api/workspace`, 'PUT', { caminho: ws })
      const r = await enviar(`${base}/api/ferramentas/ffmpeg/verificar`, 'POST')
      const corpo = (await r.json()) as { ferramenta: Record<string, unknown>; gravacao: { estado: string } }
      expect(corpo.gravacao.estado).toBe('ok')
      expect(corpo.ferramenta).not.toHaveProperty('gravacao')
    })
  })

  it('GET duas vezes usa a checagem uma vez só; verificar e instalar ignoram o cache', async () => {
    await com_servidor(async (base, chamadas) => {
      await enviar(`${base}/api/workspace`, 'PUT', { caminho: ws })
      await fetch(`${base}/api/ferramentas`)
      await fetch(`${base}/api/ferramentas`)
      expect(chamadas).toHaveLength(1) // só a rodada do PUT (ffmpeg); os GET usam o cache
      await enviar(`${base}/api/ferramentas/ffmpeg/verificar`, 'POST')
      expect(chamadas).toHaveLength(2)
      await enviar(`${base}/api/ferramentas/ffmpeg/instalar`, 'POST')
      expect(chamadas).toHaveLength(3)
      expect(chamadas).not.toContain('icacls')
    })
  })

  it('a rota de ajuste com administrador não existe mais (404)', async () => {
    await com_servidor(async (base) => {
      const r = await enviar(`${base}/api/ferramentas/permissoes/ajustar`, 'POST')
      expect(r.status).toBe(404)
    })
  })
})
