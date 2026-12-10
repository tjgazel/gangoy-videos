// narracao-primeiro · 6.1 · Navegador do render (Chrome Headless Shell do Remotion) no painel Ferramentas:
//  - ausente = estado "ausente" (faltando) com orientação em pt-BR;
//  - detecção em <ferramentas>/chrome-headless-shell/ (candidatos reais);
//  - instalar baixa o zip, extrai, normaliza a subpasta e fica idempotente.
// Probes e download são fakes: nada de rede nem de navegador real.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  instalar_ferramenta,
  NOMES_FERRAMENTAS,
  probes_reais,
  verificar_ferramenta,
  type ProbesFerramentas,
} from '../../../backend/ferramentas/ferramentas'
import {
  URL_NAVEGADOR_RENDER,
  type DepsInstalarFerramentas,
} from '../../../backend/ferramentas/instalar_ferramentas'

function probes(navegador: () => string | null): ProbesFerramentas {
  return {
    ffmpeg_binario: () => null,
    ollama_version: async () => null,
    python_binario: () => null,
    comfyui_saude: async () => false,
    comfyui_repo_presente: async () => false,
    comfyui_deps_ok: async () => false,
    comfyui_torch_cuda: async () => false,
    navegador_render_binario: navegador,
  }
}

describe('navegador do render (narracao-primeiro 6.1)', () => {
  let raiz: string
  const cwd_anterior = process.cwd()
  beforeEach(async () => {
    raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-navegador-'))
    process.chdir(raiz)
  })
  afterEach(async () => {
    process.chdir(cwd_anterior)
    await rm(raiz, { recursive: true, force: true })
  })

  it('está na lista de ferramentas do painel', () => {
    expect(NOMES_FERRAMENTAS).toContain('navegador_render')
  })

  it('ausente → estado "ausente" com orientação em pt-BR', async () => {
    const s = await verificar_ferramenta(probes(() => null), 'navegador_render')
    expect(s?.estado).toBe('ausente')
    expect(s?.rotulo).toContain('Navegador')
    expect(s?.mensagem).toContain('Instalar')
  })

  it('sem a sonda configurada (probes antigos) → ausente, sem lançar', async () => {
    const antigo = { ...probes(() => null) } as Partial<ProbesFerramentas>
    delete antigo.navegador_render_binario
    const s = await verificar_ferramenta(antigo as ProbesFerramentas, 'navegador_render')
    expect(s?.estado).toBe('ausente')
  })

  it('presente → ok com o caminho', async () => {
    const exe = path.join(raiz, 'ferramentas', 'chrome-headless-shell', 'chrome-headless-shell.exe')
    const s = await verificar_ferramenta(probes(() => exe), 'navegador_render')
    expect(s?.estado).toBe('ok')
    expect(s?.mensagem.replace(/\\/g, '/')).toContain('chrome-headless-shell/chrome-headless-shell.exe')
  })

  it('a sonda real detecta o executável em <ferramentas>/chrome-headless-shell/', async () => {
    const pasta = path.join(raiz, 'ferramentas', 'chrome-headless-shell')
    const reais = probes_reais()
    expect(reais.navegador_render_binario?.()).toBeNull()
    await mkdir(pasta, { recursive: true })
    await writeFile(path.join(pasta, 'chrome-headless-shell.exe'), '')
    expect(reais.navegador_render_binario?.()).toBe(path.join(pasta, 'chrome-headless-shell.exe'))
  })

  it('instalar: baixa o zip, normaliza a subpasta e fica idempotente na 2ª vez', async () => {
    const baixados: string[] = []
    const deps: DepsInstalarFerramentas = {
      baixar: async (url, destino, aoBaixar) => {
        baixados.push(url)
        await mkdir(path.dirname(destino), { recursive: true })
        await writeFile(destino, '')
        aoBaixar?.(10, 100)
      },
      // O zip do Chrome for Testing extrai em chrome-headless-shell-win64/.
      extrair: async (_arquivo, destino) => {
        const sub = path.join(destino, 'chrome-headless-shell-win64')
        await mkdir(sub, { recursive: true })
        await writeFile(path.join(sub, 'chrome-headless-shell.exe'), '')
      },
      habilitar_pip: async () => {},
      pip_instalar_requisitos: async () => {},
      pip_instalar_pacotes: async () => {},
      garantir_path_comfyui: async () => {},
    }
    const exe = path.join(raiz, 'ferramentas', 'chrome-headless-shell', 'chrome-headless-shell.exe')
    const p = probes(() => (existsSync(exe) ? exe : null))
    const fases: string[] = []

    const primeira = await instalar_ferramenta(p, 'navegador_render', deps, (fase) => fases.push(fase))
    expect(primeira?.estado).toBe('ok')
    expect(baixados).toEqual([URL_NAVEGADOR_RENDER])
    expect(existsSync(exe)).toBe(true)
    expect(fases).toContain('baixando')
    expect(fases).toContain('extraindo')

    const segunda = await instalar_ferramenta(p, 'navegador_render', deps)
    expect(segunda?.estado).toBe('ok')
    expect(baixados).toHaveLength(1)
  })

  it('instalar com o download falhando → falha com mensagem em pt-BR', async () => {
    const deps = {
      baixar: async () => { throw new Error('sem rede') },
      extrair: async () => {},
    } as unknown as DepsInstalarFerramentas
    const s = await instalar_ferramenta(probes(() => null), 'navegador_render', deps)
    expect(s?.estado).toBe('falha')
    expect(s?.mensagem).toContain('sem rede')
  })
})
