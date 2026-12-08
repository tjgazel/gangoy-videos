// permissoes-ferramentas · D10: versão instalada x mais recente de cada ferramenta.
// Falha de rede ou resposta inesperada nunca vira erro: devolve undefined (sem botão "Atualizar").
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { config_padrao, NOME_PYTHON_EXE } from '../config'

export const URL_VERSAO_FFMPEG = 'https://www.gyan.dev/ffmpeg/builds/release-version'
export const URL_VERSAO_COMFYUI = 'https://api.github.com/repos/comfyanonymous/ComfyUI/releases/latest'
export const URL_VERSAO_KOKORO = 'https://pypi.org/pypi/kokoro/json'

export const VALIDADE_CACHE_MS = 6 * 60 * 60 * 1000

export interface DepsChecadorVersoes {
  // Baixa o corpo como texto (a implementação real deve seguir redirecionamentos:
  // a API do GitHub responde 301 para o repositório Comfy-Org/ComfyUI).
  buscar_texto: (url: string) => Promise<string>
  // Versão instalada (ex.: "9.0.2"), ou undefined se não der para ler.
  ler_instalada: (nome: string) => Promise<string | undefined>
  agora: () => number
}

export interface ChecadorVersoes {
  versao_disponivel: (nome: string) => Promise<string | undefined>
  // Versão instalada, para a tela Sistema mostrar "ok · <versão>" (falha = undefined, sem lançar).
  versao_instalada?: (nome: string) => Promise<string | undefined>
}

// "v0.45.0", "9.0.2-essentials_build-www.gyan.dev" -> [0,45,0], [9,0,2]
function partes_numericas(versao: string): number[] {
  const m = /\d+(?:\.\d+)*/.exec(versao.trim().replace(/^v/i, ''))
  return m ? m[0].split('.').map(Number) : []
}

// <0 se a < b, 0 se iguais, >0 se a > b. Partes ausentes valem 0 ("9.1" = "9.1.0").
export function comparar_versoes(a: string, b: string): number {
  const pa = partes_numericas(a)
  const pb = partes_numericas(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

function normalizar(versao: string): string | undefined {
  const m = /\d+(?:\.\d+)*/.exec(versao.trim().replace(/^v/i, ''))
  return m ? m[0] : undefined
}

async function mais_recente(nome: string, buscar_texto: DepsChecadorVersoes['buscar_texto']): Promise<string | undefined> {
  if (nome === 'ffmpeg') {
    return normalizar((await buscar_texto(URL_VERSAO_FFMPEG)).split(/\r?\n/)[0] ?? '')
  }
  if (nome === 'comfyui') {
    const json = JSON.parse(await buscar_texto(URL_VERSAO_COMFYUI)) as { tag_name?: unknown }
    return typeof json.tag_name === 'string' ? normalizar(json.tag_name) : undefined
  }
  if (nome === 'kokoro') {
    const json = JSON.parse(await buscar_texto(URL_VERSAO_KOKORO)) as { info?: { version?: unknown } }
    return typeof json.info?.version === 'string' ? normalizar(json.info.version) : undefined
  }
  return undefined // python (fixo) e ollama: sem atualização por aqui
}

export function criar_checador_versoes(deps: DepsChecadorVersoes): ChecadorVersoes {
  // Cache só do valor "mais recente" por fonte; falhas não entram no cache.
  const cache = new Map<string, { valor: string; ate: number }>()

  async function recente_com_cache(nome: string): Promise<string | undefined> {
    const em_cache = cache.get(nome)
    if (em_cache && deps.agora() < em_cache.ate) return em_cache.valor
    const valor = await mais_recente(nome, deps.buscar_texto)
    if (valor) cache.set(nome, { valor, ate: deps.agora() + VALIDADE_CACHE_MS })
    return valor
  }

  return {
    async versao_instalada(nome) {
      try {
        return await deps.ler_instalada(nome)
      } catch {
        return undefined
      }
    },
    async versao_disponivel(nome) {
      try {
        if (nome !== 'ffmpeg' && nome !== 'comfyui' && nome !== 'kokoro') return undefined
        const instalada = await deps.ler_instalada(nome)
        if (!instalada || !normalizar(instalada)) return undefined
        const recente = await recente_com_cache(nome)
        if (!recente) return undefined
        return comparar_versoes(instalada, recente) < 0 ? recente : undefined
      } catch {
        return undefined
      }
    },
  }
}

// --- Implementações reais (raiz do app = cwd, como em ferramentas.ts) ---

export const TIMEOUT_REDE_MS = 5000

// fetch com User-Agent (a API do GitHub exige), redirecionamento seguido (301 do ComfyUI
// para Comfy-Org/ComfyUI) e timeout curto. Resposta não-2xx vira erro (o checador devolve undefined).
export async function buscar_texto_real(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'GangoyVideos' },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_REDE_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`)
  return res.text()
}

function executar(exe: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(exe, args, { timeout: 10_000, windowsHide: true }, (erro, stdout) =>
      erro ? reject(erro) : resolve(String(stdout)),
    )
  })
}

// "ffmpeg version 9.0.2-essentials_build-www.gyan.dev Copyright ..." -> "9.0.2"
export function extrair_versao_ffmpeg(saida: string): string | undefined {
  return /version\s+(\d+(?:\.\d+)*)/i.exec(saida.split(/\r?\n/)[0] ?? '')?.[1]
}

// `__version__ = "0.45.0"` em comfyui_version.py
export function extrair_versao_comfyui(fonte: string): string | undefined {
  return /__version__\s*=\s*["']([^"']+)["']/.exec(fonte)?.[1]
}

// "Python 3.12.10" -> "3.12.10"
export function extrair_versao_python(saida: string): string | undefined {
  return /Python\s+(\d+(?:\.\d+)*)/i.exec(saida)?.[1]
}

export function ler_instalada_real(raiz_ferramentas: string = config_padrao().dir_ferramentas) {
  return async (nome: string): Promise<string | undefined> => {
    try {
      if (nome === 'ffmpeg') {
        const exe = [path.join(raiz_ferramentas, 'ffmpeg', 'bin', 'ffmpeg.exe'), path.join(raiz_ferramentas, 'ffmpeg', 'ffmpeg.exe')].find((c) => existsSync(c))
        return exe ? extrair_versao_ffmpeg(await executar(exe, ['-version'])) : undefined
      }
      if (nome === 'comfyui') {
        const arquivo = path.join(raiz_ferramentas, 'comfyui', 'comfyui_version.py')
        return existsSync(arquivo) ? extrair_versao_comfyui(await readFile(arquivo, 'utf8')) : undefined
      }
      if (nome === 'python') {
        const python = path.join(raiz_ferramentas, 'python', NOME_PYTHON_EXE)
        return existsSync(python) ? extrair_versao_python(await executar(python, ['--version'])) : undefined
      }
      if (nome === 'kokoro') {
        const python = path.join(raiz_ferramentas, 'python', NOME_PYTHON_EXE)
        if (!existsSync(python)) return undefined
        const saida = await executar(python, ['-c', "import importlib.metadata as m; print(m.version('kokoro'))"])
        return saida.trim() || undefined
      }
    } catch {
      /* ilegível: sem botão Atualizar */
    }
    return undefined
  }
}

export function criar_checador_versoes_real(): ChecadorVersoes {
  return criar_checador_versoes({
    buscar_texto: buscar_texto_real,
    ler_instalada: ler_instalada_real(),
    agora: () => Date.now(),
  })
}

// Padrão dos testes e do servidor sem injeção: nunca consulta rede nem binário.
export const checador_versoes_inerte: ChecadorVersoes = { versao_disponivel: async () => undefined }
