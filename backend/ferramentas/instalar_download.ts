// estudar-referencias 1.1 · Ferramenta de download de vídeos (design D1).
// - `yt-dlp` e `yt-dlp-ejs`, fixados em `ferramentas/download/requisitos.txt`, vão para
//   um site próprio (`ferramentas/download/site`) com `pip install --no-deps --target`,
//   no Python embutido: nada de administrador nem de pacote no site do Python.
// - O yt-dlp exige um runtime de JavaScript para o YouTube: o `deno.exe` (versão
//   fixada abaixo) é baixado para `ferramentas/download/deno.exe`.
// - Sonda: `yt_dlp` importável a partir do site (o Python embutido ignora o
//   PYTHONPATH, então o `-c` põe o site no sys.path) + deno.exe presente.
// - O Deno é baixado e extraído numa pasta temporária ANTES do pip: se o download
//   falhar, nada é instalado pela metade.
// - Tudo que toca o mundo entra por `DepsDownload` (fakes nos testes).
import { existsSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { config_padrao } from '../nucleo/config'
import { deps_reais as deps_instalar_reais, desaninhar, rodar_processo, type AoProgresso } from './instalar_ferramentas'
import { caminhos_voz_local, deps_voz_local_reais } from './instalar_voz_local'

// Versão estável conferida em api.github.com/repos/denoland/deno/releases/latest (09/12/2026).
export const VERSAO_DENO = '2.9.9'
export const URL_DENO = `https://github.com/denoland/deno/releases/download/v${VERSAO_DENO}/deno-x86_64-pc-windows-msvc.zip`
const PASTA_ATUALIZACAO = '_atualizacao'

export interface CaminhosDownload {
  python: string
  raiz: string
  site: string
  requisitos: string
  deno: string
}

export function caminhos_download(
  dir_ferramentas: string = config_padrao().dir_ferramentas,
  python: string = config_padrao().caminho_python,
): CaminhosDownload {
  const raiz = path.join(dir_ferramentas, 'download')
  return {
    python,
    raiz,
    site: path.join(raiz, 'site'),
    requisitos: path.join(raiz, 'requisitos.txt'),
    deno: path.join(raiz, 'deno.exe'),
  }
}

export interface DepsDownload {
  // Roda um comando de instalação; lança Error (pt-BR) se o código não for 0.
  executar(exe: string, args: readonly string[]): Promise<void>
  // Roda `python -c <codigo>` e devolve o código de saída (null se não rodou).
  checar_python(codigo: string): Promise<number | null>
  existe(caminho: string): boolean
  baixar(url: string, destino: string, aoBaixar?: (bytes: number, total?: number) => void): Promise<void>
  extrair(arquivo: string, destino: string): Promise<void>
}

export type EstadoDownload = 'pronto' | 'nao_instalado'
export interface SondaDownload {
  estado: EstadoDownload
  motivo: string
}

const lit = (texto: string): string => JSON.stringify(texto)

function codigo_sonda_yt_dlp(c: CaminhosDownload): string {
  return (
    `import sys; sys.path.insert(0, ${lit(c.site)}); ` +
    "import importlib.util as u; sys.exit(0 if u.find_spec('yt_dlp') else 1)"
  )
}

async function pacotes_ok(deps: DepsDownload, c: CaminhosDownload): Promise<boolean> {
  return (await deps.checar_python(codigo_sonda_yt_dlp(c))) === 0
}

export async function sondar_download(
  deps: DepsDownload,
  c: CaminhosDownload = caminhos_download(),
): Promise<SondaDownload> {
  if (!(await pacotes_ok(deps, c))) {
    return { estado: 'nao_instalado', motivo: 'O yt-dlp não está instalado em ferramentas/download/site.' }
  }
  if (!deps.existe(c.deno)) {
    return { estado: 'nao_instalado', motivo: 'O Deno (runtime de JavaScript do yt-dlp) não está em ferramentas/download/deno.exe.' }
  }
  return { estado: 'pronto', motivo: 'Download de vídeos pronto: yt-dlp e Deno instalados.' }
}

export type ResultadoInstalacaoDownload = { ok: true } | { ok: false; erro: string }

// Etapas idempotentes: Deno (baixado para a pasta temporária, se falta) → pacotes
// (se faltam) → deno.exe movido para o lugar. `forcar` refaz as duas ("Atualizar").
export async function instalar_download(
  deps: DepsDownload,
  opcoes: { caminhos?: CaminhosDownload; aoProgresso?: AoProgresso; forcar?: boolean } = {},
): Promise<ResultadoInstalacaoDownload> {
  const c = opcoes.caminhos ?? caminhos_download()
  const forcar = opcoes.forcar === true
  const tmp = path.join(c.raiz, PASTA_ATUALIZACAO)
  try {
    if (!deps.existe(c.python)) {
      throw new Error('Python embutido não encontrado em ferramentas/python/ — instale o Python antes da ferramenta de download')
    }
    const baixar_deno = forcar || !deps.existe(c.deno)
    if (baixar_deno) {
      await mkdir(c.raiz, { recursive: true })
      await rm(tmp, { recursive: true, force: true })
      await mkdir(tmp, { recursive: true })
      const zip = path.join(tmp, 'deno.zip')
      opcoes.aoProgresso?.('baixando', {})
      await deps.baixar(URL_DENO, zip, (bytes, total) => opcoes.aoProgresso?.('baixando', { bytes, total }))
      opcoes.aoProgresso?.('extraindo', {})
      await deps.extrair(zip, tmp)
      await rm(zip, { force: true })
      await desaninhar(tmp, 'deno.exe', 'Deno')
    }
    if (forcar || !(await pacotes_ok(deps, c))) {
      opcoes.aoProgresso?.('pip', {})
      await deps.executar(c.python, ['-m', 'pip', 'install', '--no-deps', '--upgrade', '--target', c.site, '-r', c.requisitos])
    }
    if (baixar_deno) {
      await rm(c.deno, { force: true })
      await rename(path.join(tmp, 'deno.exe'), c.deno)
    }
    return { ok: true }
  } catch (erro: unknown) {
    const mensagem =
      erro instanceof Error && erro.message.trim() ? erro.message : 'Falha desconhecida durante a instalação da ferramenta de download.'
    return { ok: false, erro: mensagem }
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

// --- Implementação real: o mesmo download/extração e o mesmo `python -c` das outras ferramentas.
export function deps_download_reais(c: CaminhosDownload = caminhos_download()): DepsDownload {
  const instalar = deps_instalar_reais()
  const voz = deps_voz_local_reais(caminhos_voz_local(undefined, c.python))
  return {
    executar: (exe, args) => rodar_processo(exe, [...args], c.python),
    checar_python: (codigo) => voz.checar_python(codigo),
    existe: (caminho) => existsSync(caminho),
    baixar: (url, destino, aoBaixar) => instalar.baixar(url, destino, aoBaixar),
    extrair: (arquivo, destino) => instalar.extrair(arquivo, destino),
  }
}
