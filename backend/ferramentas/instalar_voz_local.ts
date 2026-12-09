// vozes-gratis 2.6 · VoxCPM2 e transcritor (faster-whisper) como ferramentas
// (design D1, D5 e a prova de conceito 1.1).
// - Os pacotes vão para uma pasta isolada (`ferramentas/voz_local/site`) com
//   `pip install --no-deps --target`, a partir da lista fixada em
//   `ferramentas/tts/voz_local_requisitos.txt`. O torch NÃO está na lista: é o do
//   Python embutido, e nenhum comando aqui o altera. Nenhum pip roda sem --target.
// - O Python embutido ignora o PYTHONPATH (arquivo `._pth`): todo `-c` põe o site
//   no sys.path antes de qualquer import.
// - Os modelos são baixados com huggingface_hub.snapshot_download; ao terminar, o
//   script grava um marcador, para um download interrompido não contar como pronto.
// - Tudo que toca o mundo entra por `DepsVozLocal` (executor falso nos testes).
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { config_padrao } from '../nucleo/config'
import { rodar_processo, type AoProgresso } from './instalar_ferramentas'
import { fonte_sistema, type Gpu } from '../sistema/perfil_recursos'

export const INDICE_TORCH_CU134 = 'https://download.pytorch.org/whl/cu134'
export const REPO_VOXCPM = 'openbmb/VoxCPM2'
export const REPO_WHISPER = 'Systran/faster-whisper-small'
export const VRAM_MINIMA_GB = 8
// O nvidia-smi informa a VRAM útil (uma placa de 8 GB aparece com ~7,9 GB).
const TOLERANCIA_VRAM_GB = 0.25
const MARCADOR = 'download_completo.txt'

export interface CaminhosVozLocal {
  python: string
  raiz: string
  site: string
  modelo: string
  whisper: string
  requisitos: string
  marcador_modelo: string
  marcador_whisper: string
}

export function caminhos_voz_local(
  dir_ferramentas: string = config_padrao().dir_ferramentas,
  python: string = config_padrao().caminho_python,
): CaminhosVozLocal {
  const raiz = path.join(dir_ferramentas, 'voz_local')
  const modelo = path.join(raiz, 'modelo')
  const whisper = path.join(raiz, 'whisper')
  return {
    python,
    raiz,
    site: path.join(raiz, 'site'),
    modelo,
    whisper,
    requisitos: path.join(dir_ferramentas, 'tts', 'voz_local_requisitos.txt'),
    marcador_modelo: path.join(modelo, MARCADOR),
    marcador_whisper: path.join(whisper, MARCADOR),
  }
}

export interface DepsVozLocal {
  // Roda um comando de instalação; lança Error (pt-BR) se o código não for 0.
  executar(exe: string, args: readonly string[]): Promise<void>
  // Roda `python -c <codigo>` e devolve o código de saída (null se não rodou).
  checar_python(codigo: string): Promise<number | null>
  existe(caminho: string): boolean
  listar_gpus(): readonly Gpu[]
}

export type EstadoVozLocal = 'pronto' | 'nao_instalado' | 'indisponivel'
export interface SondaVozLocal {
  estado: EstadoVozLocal
  motivo: string
}

// Literal Python seguro para caminhos (JSON escapa as barras invertidas).
const lit = (texto: string): string => JSON.stringify(texto)
const prefixo_site = (c: CaminhosVozLocal): string => `import sys; sys.path.insert(0, ${lit(c.site)}); `

// Sai com 0 se voxcpm é encontrado no site e o torch tem CUDA; 2 se o torch não
// tem CUDA; 1 (exceção) se faltam os pacotes. find_spec evita carregar o modelo.
function codigo_sonda_voxcpm(c: CaminhosVozLocal): string {
  return (
    prefixo_site(c) +
    'import importlib.util as u; ' +
    "sys.exit(1) if u.find_spec('voxcpm') is None else None; " +
    'import torch; sys.exit(0 if torch.cuda.is_available() else 2)'
  )
}

function codigo_sonda_transcritor(c: CaminhosVozLocal): string {
  return prefixo_site(c) + "import importlib.util as u; sys.exit(0 if u.find_spec('faster_whisper') else 1)"
}

function codigo_download(c: CaminhosVozLocal, repo: string, destino: string): string {
  const marcador = path.join(destino, MARCADOR)
  return (
    prefixo_site(c) +
    'from huggingface_hub import snapshot_download; ' +
    `snapshot_download('${repo}', local_dir=${lit(destino)}); ` +
    `open(${lit(marcador)}, 'w').write('ok')`
  )
}

function gpu_adequada(deps: DepsVozLocal): SondaVozLocal | null {
  const gpus = deps.listar_gpus()
  if (gpus.length === 0) {
    return { estado: 'indisponivel', motivo: 'Nenhuma GPU NVIDIA encontrada; o VoxCPM2 precisa de uma com pelo menos 8 GB de VRAM.' }
  }
  const maior = Math.max(...gpus.map((g) => g.vram_total_gb))
  if (maior < VRAM_MINIMA_GB - TOLERANCIA_VRAM_GB) {
    const gb = maior.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
    return { estado: 'indisponivel', motivo: `A maior GPU NVIDIA tem ${gb} GB de VRAM; o VoxCPM2 precisa de pelo menos 8 GB.` }
  }
  return null
}

// Ordem: GPU (não adianta instalar sem ela) → pacotes e torch CUDA → modelo.
export async function sondar_voxcpm(
  deps: DepsVozLocal,
  c: CaminhosVozLocal = caminhos_voz_local(),
): Promise<SondaVozLocal> {
  const sem_gpu = gpu_adequada(deps)
  if (sem_gpu) return sem_gpu
  const codigo = await deps.checar_python(codigo_sonda_voxcpm(c))
  if (codigo === 2) {
    return { estado: 'indisponivel', motivo: 'O torch do Python embutido não enxerga CUDA; o VoxCPM2 roda só na GPU.' }
  }
  if (codigo !== 0) {
    return { estado: 'nao_instalado', motivo: 'Os pacotes do VoxCPM2 não estão instalados em ferramentas/voz_local/site.' }
  }
  if (!deps.existe(c.marcador_modelo)) {
    return { estado: 'nao_instalado', motivo: 'O modelo do VoxCPM2 não foi baixado para ferramentas/voz_local/modelo.' }
  }
  return { estado: 'pronto', motivo: 'VoxCPM2 pronto: pacotes, modelo e GPU NVIDIA com 8 GB ou mais.' }
}

// O transcritor roda na CPU (int8, design D5): não exige GPU.
export async function sondar_transcritor(
  deps: DepsVozLocal,
  c: CaminhosVozLocal = caminhos_voz_local(),
): Promise<SondaVozLocal> {
  if ((await deps.checar_python(codigo_sonda_transcritor(c))) !== 0) {
    return { estado: 'nao_instalado', motivo: 'O faster-whisper não está instalado em ferramentas/voz_local/site.' }
  }
  if (!deps.existe(c.marcador_whisper)) {
    return { estado: 'nao_instalado', motivo: 'O modelo do transcritor não foi baixado para ferramentas/voz_local/whisper.' }
  }
  return { estado: 'pronto', motivo: 'Transcritor pronto: faster-whisper small na CPU.' }
}

// Usada pela 2.5 como `pronto()` do provedor VoxCPM2.
export async function voz_local_pronta(
  deps: DepsVozLocal = deps_voz_local_reais(),
  c: CaminhosVozLocal = caminhos_voz_local(),
): Promise<boolean> {
  return (await sondar_voxcpm(deps, c)).estado === 'pronto'
}

export type ResultadoInstalacaoVozLocal = { ok: true } | { ok: false; erro: string }

// Etapas idempotentes, nesta ordem: pacotes (se faltam) → modelo VoxCPM2 (só
// quando pedido) → modelo do whisper. A primeira falha interrompe.
export async function instalar_voz_local(
  deps: DepsVozLocal,
  opcoes: { caminhos?: CaminhosVozLocal; modelo_voxcpm: boolean; aoProgresso?: AoProgresso },
): Promise<ResultadoInstalacaoVozLocal> {
  const c = opcoes.caminhos ?? caminhos_voz_local()
  try {
    const pacotes_ok =
      (await deps.checar_python(codigo_sonda_transcritor(c))) === 0 &&
      (!opcoes.modelo_voxcpm ||
        (await deps.checar_python(prefixo_site(c) + "import importlib.util as u; sys.exit(0 if u.find_spec('voxcpm') else 1)")) === 0)
    if (!pacotes_ok) {
      opcoes.aoProgresso?.('pip', {})
      await deps.executar(c.python, [
        '-m', 'pip', 'install', '--no-deps', '--upgrade',
        '--target', c.site,
        '--extra-index-url', INDICE_TORCH_CU134,
        '-r', c.requisitos,
      ])
    }
    if (opcoes.modelo_voxcpm && !deps.existe(c.marcador_modelo)) {
      opcoes.aoProgresso?.('baixando', {})
      await deps.executar(c.python, ['-c', codigo_download(c, REPO_VOXCPM, c.modelo)])
    }
    if (!deps.existe(c.marcador_whisper)) {
      opcoes.aoProgresso?.('baixando', {})
      await deps.executar(c.python, ['-c', codigo_download(c, REPO_WHISPER, c.whisper)])
    }
    return { ok: true }
  } catch (erro: unknown) {
    const mensagem =
      erro instanceof Error && erro.message.trim() ? erro.message : 'Falha desconhecida durante a instalação da voz local.'
    return { ok: false, erro: mensagem }
  }
}

// --- Implementações reais ---

function checar_python_real(python: string, codigo: string): Promise<number | null> {
  if (!existsSync(python)) return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const filho = spawn(python, ['-c', codigo], { stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true })
      filho.on('error', () => resolve(null))
      filho.on('close', (codigo_saida: number | null) => resolve(codigo_saida))
    } catch {
      resolve(null)
    }
  })
}

export function deps_voz_local_reais(c: CaminhosVozLocal = caminhos_voz_local()): DepsVozLocal {
  return {
    executar: (exe, args) => rodar_processo(exe, [...args], c.python),
    checar_python: (codigo) => checar_python_real(c.python, codigo),
    existe: (caminho) => existsSync(caminho),
    listar_gpus: () => fonte_sistema.listar_gpus(),
  }
}
