// estudar-referencias 1.1 · Ferramenta de download (design D1; spec estudo-referencias,
// "Ferramenta de download"): yt-dlp + yt-dlp-ejs num site próprio por `pip --target` e
// o deno.exe baixado para ferramentas/download/. Tudo falso: sem Python, sem rede.
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { instalar_ferramenta, NOMES_FERRAMENTAS, verificar_ferramenta, type ProbesFerramentas } from '../../../backend/ferramentas/ferramentas'
import {
  caminhos_download,
  instalar_download,
  sondar_download,
  URL_DENO,
  type CaminhosDownload,
  type DepsDownload,
} from '../../../backend/ferramentas/instalar_download'

let raiz: string
let C: CaminhosDownload

beforeEach(async () => {
  raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-download-'))
  C = caminhos_download(raiz, path.join(raiz, 'python', 'python.exe'))
  await mkdir(path.dirname(C.python), { recursive: true })
  await writeFile(C.python, '')
})

afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

interface Maquina {
  pacotes?: boolean
  falha_download?: boolean
}

function deps_maquina(m: Maquina = {}): DepsDownload & { comandos: string[][]; urls: string[] } {
  const estado = { pacotes: false, ...m }
  const comandos: string[][] = []
  const urls: string[] = []
  return {
    comandos,
    urls,
    executar: async (_exe, args) => {
      comandos.push([...args])
      if (args.includes('pip')) estado.pacotes = true
    },
    checar_python: async (codigo) => (codigo.includes(JSON.stringify(C.site)) && codigo.includes('yt_dlp') && estado.pacotes ? 0 : 1),
    existe: (caminho) => existsSync(caminho),
    baixar: async (url, destino) => {
      urls.push(url)
      if (estado.falha_download) throw new Error('Falha ao baixar o Deno (HTTP 503). Verifique a rede e tente de novo.')
      await writeFile(destino, 'zip')
    },
    // O zip oficial do Deno traz o deno.exe na raiz.
    extrair: async (_arquivo, destino) => {
      await writeFile(path.join(destino, 'deno.exe'), 'deno')
    },
  }
}

describe('estudar-referencias 1.1 — caminhos e sonda', () => {
  it('caminhos ficam em ferramentas/download/', () => {
    expect(C.site).toBe(path.join(raiz, 'download', 'site'))
    expect(C.requisitos).toBe(path.join(raiz, 'download', 'requisitos.txt'))
    expect(C.deno).toBe(path.join(raiz, 'download', 'deno.exe'))
  })

  it('URL do Deno fixada numa versão 2.x para Windows x64', () => {
    expect(URL_DENO).toMatch(/^https:\/\/github\.com\/denoland\/deno\/releases\/download\/v2\.\d+\.\d+\/deno-x86_64-pc-windows-msvc\.zip$/)
  })

  it('requisitos fixam yt-dlp e yt-dlp-ejs com ==versão', async () => {
    const texto = await readFile(path.join(process.cwd(), 'ferramentas', 'download', 'requisitos.txt'), 'utf8')
    expect(texto).toMatch(/^yt-dlp==\d[\w.]*$/m)
    expect(texto).toMatch(/^yt-dlp-ejs==\d[\w.]*$/m)
  })

  it('não instalado sem os pacotes nem o deno', async () => {
    const r = await sondar_download(deps_maquina(), C)
    expect(r.estado).toBe('nao_instalado')
    expect(r.motivo).toContain('yt-dlp')
  })

  it('não instalado com os pacotes mas sem o deno.exe', async () => {
    const r = await sondar_download(deps_maquina({ pacotes: true }), C)
    expect(r.estado).toBe('nao_instalado')
    expect(r.motivo).toContain('Deno')
  })
})

describe('estudar-referencias 1.1 — instalação', () => {
  it('instala com pip --target e baixa e extrai o deno.exe', async () => {
    const deps = deps_maquina()
    const r = await instalar_download(deps, { caminhos: C })
    expect(r).toEqual({ ok: true })
    expect(deps.comandos).toEqual([
      ['-m', 'pip', 'install', '--no-deps', '--upgrade', '--target', C.site, '-r', C.requisitos],
    ])
    expect(deps.urls).toEqual([URL_DENO])
    expect(await readFile(C.deno, 'utf8')).toBe('deno')
    // Sem sobras da pasta temporária.
    expect((await readdir(path.dirname(C.deno))).sort()).toEqual(['deno.exe'])
    expect((await sondar_download(deps, C)).estado).toBe('pronto')
  })

  it('falha no download: erro em pt-BR e nada instalado pela metade', async () => {
    const deps = deps_maquina({ falha_download: true })
    const r = await instalar_download(deps, { caminhos: C })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erro).toContain('Verifique a rede')
    expect(deps.comandos).toEqual([])
    expect(existsSync(C.deno)).toBe(false)
    expect(existsSync(path.join(path.dirname(C.deno), '_atualizacao'))).toBe(false)
  })

  it('sem o Python embutido, recusa em pt-BR sem baixar nada', async () => {
    await rm(C.python)
    const deps = deps_maquina()
    const r = await instalar_download(deps, { caminhos: C })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erro).toContain('Python embutido')
    expect(deps.urls).toEqual([])
  })

  it('reexecução é idempotente: nada é baixado nem instalado de novo', async () => {
    const deps = deps_maquina()
    await instalar_download(deps, { caminhos: C })
    const r = await instalar_download(deps, { caminhos: C })
    expect(r).toEqual({ ok: true })
    expect(deps.comandos).toHaveLength(1)
    expect(deps.urls).toHaveLength(1)
  })

  it('forcar reinstala os pacotes e o deno', async () => {
    const deps = deps_maquina()
    await instalar_download(deps, { caminhos: C })
    await instalar_download(deps, { caminhos: C, forcar: true })
    expect(deps.comandos).toHaveLength(2)
    expect(deps.urls).toHaveLength(2)
    expect(existsSync(C.deno)).toBe(true)
  })
})

describe('estudar-referencias 1.1 — painel de ferramentas', () => {
  function probes(download?: DepsDownload): ProbesFerramentas {
    return {
      ffmpeg_binario: () => null,
      ollama_version: async () => null,
      python_binario: () => null,
      comfyui_saude: async () => false,
      comfyui_repo_presente: async () => false,
      comfyui_deps_ok: async () => false,
      comfyui_torch_cuda: async () => false,
      download,
      caminhos_download: C,
    }
  }

  it('aparece na lista com o rótulo "Download de vídeos"', async () => {
    expect(NOMES_FERRAMENTAS).toContain('download')
    const s = await verificar_ferramenta(probes(deps_maquina()), 'download')
    expect(s?.rotulo).toContain('Download de vídeos')
    expect(s?.estado).toBe('ausente')
  })

  it('instalar pelo painel deixa a ferramenta ok e reporta progresso', async () => {
    const fases: string[] = []
    const deps = deps_maquina()
    const s = await instalar_ferramenta(probes(deps), 'download', undefined, (fase) => fases.push(fase))
    expect(s?.estado).toBe('ok')
    expect(fases).toContain('baixando')
    expect(fases).toContain('pip')
    const de_novo = await instalar_ferramenta(probes(deps), 'download')
    expect(de_novo?.estado).toBe('ok')
    expect(deps.urls).toHaveLength(1)
  })

  it('falha na instalação vira estado falha com mensagem em pt-BR', async () => {
    const s = await instalar_ferramenta(probes(deps_maquina({ falha_download: true })), 'download')
    expect(s?.estado).toBe('falha')
    expect(s?.mensagem).toContain('Não foi possível instalar')
  })

  it('sem sonda configurada, fica ausente sem rodar nada', async () => {
    const s = await verificar_ferramenta(probes(undefined), 'download')
    expect(s?.estado).toBe('ausente')
  })
})
