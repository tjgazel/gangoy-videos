// F0 · T-11 · Ferramentas locais (C-5): estado de ffmpeg, Ollama, Python
// embutido, ComfyUI e Kokoro + ações verificar/instalar idempotentes.
// - Probes são injetados: os testes usam fakes, o servidor usa `probes_reais`.
// - D-4: Python embutido vive em `ferramentas/python/`, sem instalação global.
// - D-6: Ollama é detectado, jamais instalado pelo app.
// - T-2 · instalar-ferramentas (D-10 a D-14): o "instalar" de ffmpeg, Python
//   e ComfyUI baixa de verdade em ferramentas/ (módulo instalar_ferramentas)
//   e a mensagem pt-BR descreve o estado ou a falta — nunca vazio. O "instalar"
//   do Ollama é no-op de verificação com a mensagem D-6 (sem download).
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { config_padrao } from '../config'

// 'http://127.0.0.1:11434' -> '127.0.0.1:11434' (texto das mensagens ao usuário).
function host_de(url: string): string {
  return url.replace(/^https?:\/\//, '')
}
import { spawn } from 'node:child_process'
import { verificar_saude } from './servico_comfyui'
import {
  deps_reais,
  instalar_kokoro,
  type DepsInstalarKokoro,
} from './instalar_kokoro'
import {
  deps_reais as deps_instalar_reais,
  instalar_comfyui,
  instalar_ffmpeg,
  instalar_python,
  type AoProgresso,
  type DepsInstalarFerramentas,
} from './instalar_ferramentas'
import {
  caminhos_voz_local,
  deps_voz_local_reais,
  instalar_voz_local,
  sondar_transcritor,
  sondar_voxcpm,
  type CaminhosVozLocal,
  type DepsVozLocal,
  type SondaVozLocal,
} from './instalar_voz_local'

export type NomeFerramenta = 'ffmpeg' | 'ollama' | 'python' | 'comfyui' | 'kokoro' | 'voxcpm' | 'transcritor'
export type EstadoFerramenta = 'ok' | 'ausente' | 'falha'

export interface StatusFerramenta {
  nome: NomeFerramenta
  rotulo: string
  estado: EstadoFerramenta
  mensagem: string
  versao: string | null
  // ativar-cuda-gpu · T-3.1: sub-estado separado do chip de instalação. null =
  // sem indicação (ferramentas que não usam torch e ComfyUI não instalado).
  torch_cuda: boolean | null
  // permissoes-ferramentas · D10: versão mais recente, só quando maior que a instalada.
  versao_disponivel?: string
}

// Ponto de contato com o mundo real: o servidor fornece a implementação
// (disco/redes locais) e os testes fornecem fakes determinísticos.
export interface ProbesFerramentas {
  ffmpeg_binario(): string | null
  ollama_version(): Promise<string | null>
  python_binario(): string | null
  // F2 · T-4 · ComfyUI: true quando responde em :8188 (padrão local).
  comfyui_saude(): Promise<boolean>
  // T-2 · D-13: repo já extraído em ferramentas/comfyui/ (requirements.txt ou
  // main.py) — presença para a idempotência do "instalar", não a porta 8188.
  comfyui_repo_presente(): Promise<boolean>
  // T-2 · D-13: dependências centrais importáveis no Python embutido — um repo
  // deixado por uma instalação interrompida não deve bloquear o "instalar".
  comfyui_deps_ok(): Promise<boolean>
  // F3 · T-4 · Kokoro-TTS (D-2): pacote importável no Python embutido E
  // ferramentas/kokoro/pesos/voices/ com ao menos um arquivo de voz.
  kokoro_presente(): Promise<boolean>
  // ativar-cuda-gpu · T-3.1: true quando o torch importável no Python embutido
  // tem `torch.cuda.is_available()`; nunca lança; sem python → false.
  comfyui_torch_cuda(): Promise<boolean>
  // vozes-gratis 2.6 · sondas e instalação do VoxCPM2 e do transcritor. Opcional:
  // probes sem ela (testes antigos) mostram as duas como "ausente", sem rodar nada.
  voz_local?: DepsVozLocal
  caminhos_voz_local?: CaminhosVozLocal
}

export const NOMES_FERRAMENTAS: readonly NomeFerramenta[] = [
  'ffmpeg', 'ollama', 'python', 'comfyui', 'kokoro', 'voxcpm', 'transcritor',
]

const ROTULOS: Record<NomeFerramenta, string> = {
  ffmpeg: 'ffmpeg (montagem de vídeo)',
  ollama: 'Ollama (enredo e continuidade)',
  python: 'Python embutido (geração de mídia)',
  comfyui: 'ComfyUI (renderização de imagem e vídeo)',
  kokoro: 'Kokoro-TTS (voz pt-BR)',
  voxcpm: 'VoxCPM2 (voz local na GPU)',
  transcritor: 'Transcritor (checagem de pronúncia)',
}

function nome_valido(nome: string): nome is NomeFerramenta {
  return (NOMES_FERRAMENTAS as readonly string[]).includes(nome)
}

function status(
  nome: NomeFerramenta,
  estado: EstadoFerramenta,
  mensagem: string,
  versao: string | null = null,
  torch_cuda: boolean | null = null, // ativar-cuda-gpu · T-3.1
): StatusFerramenta {
  return { nome, rotulo: ROTULOS[nome], estado, mensagem, versao, torch_cuda }
}

// Caminho para exibição nas mensagens: relativo à raiz do app quando possível
// (ex.: ferramentas/ffmpeg/ffmpeg.exe), para o texto ser portável entre
// sistemas e usuários. Fora da raiz (outro disco, testes) mantém o absoluto.
function exibir_caminho(caminho: string): string {
  const relativo = path.relative(config_padrao().raiz_app, caminho)
  if (!relativo.startsWith('..') && !path.isAbsolute(relativo)) return relativo
  return caminho
}

// vozes-gratis 2.6 · sonda → chip: pronto = ok; não instalado = ausente;
// indisponível = falha, com o motivo em pt-BR.
type NomeVozLocal = 'voxcpm' | 'transcritor'

async function sondar_voz_local(probes: ProbesFerramentas, nome: NomeVozLocal): Promise<SondaVozLocal | null> {
  if (!probes.voz_local) return null
  const caminhos = probes.caminhos_voz_local ?? caminhos_voz_local()
  return nome === 'voxcpm' ? sondar_voxcpm(probes.voz_local, caminhos) : sondar_transcritor(probes.voz_local, caminhos)
}

function status_voz_local(nome: NomeVozLocal, sonda: SondaVozLocal | null): StatusFerramenta {
  if (!sonda) return status(nome, 'ausente', `${ROTULOS[nome]}: sonda não configurada.`)
  if (sonda.estado === 'pronto') return status(nome, 'ok', sonda.motivo)
  if (sonda.estado === 'indisponivel') return status(nome, 'falha', `Indisponível: ${sonda.motivo}`)
  return status(
    nome,
    'ausente',
    `${sonda.motivo} Use o botão "Instalar": o app instala os pacotes numa pasta isolada, sem tocar no torch, e baixa o modelo.`,
  )
}

// Verificar é idempotente por definição: relê o estado atual e reporta.
// Devolve null para nome desconhecido (a rota traduz isso em 404).
export async function verificar_ferramenta(
  probes: ProbesFerramentas,
  nome: string,
): Promise<StatusFerramenta | null> {
  if (!nome_valido(nome)) return null
  switch (nome) {
    case 'ffmpeg': {
      const binario = probes.ffmpeg_binario()
      return binario
        ? status('ffmpeg', 'ok', `ffmpeg detectado em ${exibir_caminho(binario)}.`)
        : status(
            'ffmpeg',
            'ausente',
            'ffmpeg não encontrado. Use o botão "Instalar" — o app baixa e extrai o build em ferramentas/ffmpeg/ (decisão D-8, ação idempotente).',
          )
    }
    case 'ollama': {
      const versao = await probes.ollama_version()
      return versao
        ? status('ollama', 'ok', `Ollama respondendo (versão ${versao}).`, versao)
        : status(
            'ollama',
            'ausente',
            `O serviço local do Ollama não responde em ${host_de(config_padrao().url_ollama)}. Instale o Ollama (ollama.com) e inicie-o.`,
          )
    }
    case 'python': {
      const binario = probes.python_binario()
      return binario
        ? status('python', 'ok', `Python embutido detectado em ${exibir_caminho(binario)}.`)
        : status(
            'python',
            'ausente',
            'Python embutido ausente. Use o botão "Instalar" — o app baixa o build embeddable oficial em ferramentas/python/ (decisão D-4, ação idempotente).',
          )
    }
    // auto-abrir-comfyui · F2 T-4: o chip verifica a INSTALAÇÃO (repo +
    // dependências), não a execução (D-1). A execução é reportada à parte na
    // mensagem via comfyui_saude(); em máquina sem GPU utilizável o app não
    // inicia o ComfyUI (D-7) — explicado no texto estático, sem probe novo de
    // GPU na interface ProbesFerramentas.
    case 'comfyui': {
      const instalado = (await probes.comfyui_repo_presente()) && (await probes.comfyui_deps_ok())
      if (!instalado) {
        return status(
          'comfyui',
          'ausente',
          `ComfyUI não está instalado (repo em ferramentas/comfyui/ e/ou dependências faltando). Use o botão "Instalar" para baixar o repo e instalar as dependências (decisão D-13, ação idempotente). Após instalar, o app inicia o ComfyUI sozinho ao carregar, em ${host_de(config_padrao().url_comfyui)} (decisão D-1); em máquina sem GPU utilizável ele não inicia (decisão D-7) — nesse caso, inicie-o manualmente.`,
        )
      }
      const respondendo = await probes.comfyui_saude()
      // ativar-cuda-gpu · T-3.1: sub-estado separado do chip de instalação —
      // o torch ativo usa CUDA? Só quando instalado (ausente → null, sem chip).
      const torch_cuda = await probes.comfyui_torch_cuda()
      return respondendo
        ? status('comfyui', 'ok', `ComfyUI instalado e respondendo em ${host_de(config_padrao().url_comfyui)}.`, null, torch_cuda)
        : status(
            'comfyui',
            'ok',
            'ComfyUI instalado em ferramentas/comfyui/ — pronto para iniciar sozinho no carregamento do app (decisão D-1); em máquina sem GPU utilizável ele não inicia (decisão D-7).',
            null,
            torch_cuda,
          )
    }
    // F3 · T-4 · Kokoro-TTS: a única ferramenta que o app instala. Ausente,
    // a mensagem orienta o botão "Instalar" (ação idempotente).
    case 'kokoro': {
      const presente = await probes.kokoro_presente()
      return presente
        ? status('kokoro', 'ok', 'Kokoro-TTS disponível: pacote no Python embutido e pesos baixados.')
        : status(
            'kokoro',
            'ausente',
            'Kokoro-TTS ausente. Use o botão "Instalar" — o app instala o pacote no Python embutido e baixa os pesos (ação idempotente).',
          )
    }
    case 'voxcpm':
    case 'transcritor':
      return status_voz_local(nome, await sondar_voz_local(probes, nome))
  }
}

// No-op idempotente quando a ferramenta já está presente no app.
function ja_disponivel(nome: NomeFerramenta): StatusFerramenta {
  return status(nome, 'ok', `${ROTULOS[nome]} já disponível — não há o que instalar (ação idempotente).`)
}

// Instalar também é idempotente: presente → no-op (mesmo resultado da segunda
// vez); ausente → o app baixa e instala de verdade em ferramentas/ (módulo da
// T-1, decisões D-10 a D-13) e reporta o caminho. O Ollama é a exceção
// (D-6/D-14): a ação vira no-op de verificação, sem baixar nada.
export async function instalar_ferramenta(
  probes: ProbesFerramentas,
  nome: string,
  depsKokoro?: DepsInstalarKokoro, // F3 · T-4 · fakes nos testes; produção usa deps_reais do Kokoro
  depsInstalar?: DepsInstalarFerramentas, // T-2 · fakes nos testes; produção usa deps_reais do instalador
  aoProgresso?: AoProgresso, // T-2 · D-16/D-17 · progresso SSE: o servidor injeta o emissor
  // permissoes-ferramentas · D10: `forcar` é a ação "Atualizar" (ignora a idempotência e baixa de novo).
  opcoes: { forcar?: boolean } = {},
): Promise<StatusFerramenta | null> {
  const forcar = opcoes.forcar === true
  if (!nome_valido(nome)) return null
  if (nome === 'ollama') {
    // D-6/D-14: Ollama nunca é instalado pelo app — no-op que relê o estado
    // de verificação (ok ou ausente) e explica com a mensagem D-6.
    const estado = await verificar_ferramenta(probes, 'ollama')
    if (!estado) return null
    return status(
      'ollama',
      estado.estado,
      'O Ollama nunca é instalado pelo app (decisão D-6). Instale em ollama.com, inicie o serviço e use "Verificar".',
      estado.versao,
    )
  }
  if (nome === 'kokoro') {
    // F3 · T-4 · Idempotente: presente → no-op; ausente → pip + pesos.
    // Falha → estado "ausente" (spec F3) com a mensagem pt-BR do erro.
    if (forcar) {
      try {
        const python = config_padrao().caminho_python
        await (depsInstalar ?? deps_instalar_reais()).pip_instalar_pacotes(['kokoro'], ['-U'], python)
      } catch (erro: unknown) {
        const motivo = erro instanceof Error && erro.message.trim() ? erro.message : 'falha desconhecida'
        return status('kokoro', 'ok', `Não foi possível atualizar o Kokoro-TTS: ${motivo}. Verifique a rede e tente de novo.`)
      }
      return status('kokoro', 'ok', 'Kokoro-TTS atualizado no Python embutido.')
    }
    const presente = await probes.kokoro_presente()
    if (presente) {
      return status('kokoro', 'ok', 'Kokoro-TTS já disponível — não há o que instalar (ação idempotente).')
    }
    const resultado = await instalar_kokoro(depsKokoro ?? deps_reais())
    if (resultado.ok) {
      return status('kokoro', 'ok', 'Kokoro-TTS instalado: pacote no Python embutido e pesos em ferramentas/kokoro/pesos/.')
    }
    return status(
      'kokoro',
      'ausente',
      `Não foi possível instalar o Kokoro-TTS: ${resultado.erro}. Verifique a rede e o Python embutido e tente de novo.`,
    )
  }
  if (nome === 'voxcpm' || nome === 'transcritor') {
    // vozes-gratis 2.6 · idempotente por etapa; sem GPU adequada não baixa nada.
    const sonda = await sondar_voz_local(probes, nome)
    if (!sonda || !probes.voz_local) return status_voz_local(nome, sonda)
    if (sonda.estado === 'indisponivel') return status_voz_local(nome, sonda)
    if (sonda.estado === 'pronto' && !forcar) return ja_disponivel(nome)
    const resultado = await instalar_voz_local(probes.voz_local, {
      caminhos: probes.caminhos_voz_local,
      modelo_voxcpm: nome === 'voxcpm',
      aoProgresso,
    })
    if (!resultado.ok) {
      return status(nome, 'falha', `Não foi possível instalar: ${resultado.erro}. Verifique a rede e tente de novo.`)
    }
    return status_voz_local(nome, await sondar_voz_local(probes, nome))
  }
  const deps = depsInstalar ?? deps_instalar_reais()
  if (nome === 'ffmpeg') {
    // D-8/D-10: presente → no-op; ausente → download + extração em
    // ferramentas/ffmpeg/ (o bin/ normalizado é candidato aceito pelo probe).
    if (!forcar && probes.ffmpeg_binario()) return ja_disponivel('ffmpeg')
    const resultado = await instalar_ffmpeg(deps, undefined, aoProgresso)
    if (!resultado.ok) {
      return status('ffmpeg', 'falha', `Não foi possível instalar o ffmpeg: ${resultado.erro}. Verifique a rede e tente de novo.`)
    }
    const binario = probes.ffmpeg_binario()
    return status('ffmpeg', 'ok', binario ? `ffmpeg instalado em ${exibir_caminho(binario)}.` : 'ffmpeg instalado em ferramentas/ffmpeg/.')
  }
  if (nome === 'python') {
    // D-4/D-10/D-12: presente → no-op; ausente → build embeddable oficial +
    // pip habilitado em ferramentas/python/.
    if (probes.python_binario()) return ja_disponivel('python')
    const resultado = await instalar_python(deps, undefined, aoProgresso)
    if (!resultado.ok) {
      return status('python', 'falha', `Não foi possível instalar o Python embutido: ${resultado.erro}. Verifique a rede e tente de novo.`)
    }
    const binario = probes.python_binario()
    return status('python', 'ok', binario ? `Python embutido instalado em ${exibir_caminho(binario)}.` : 'Python embutido instalado em ferramentas/python/.')
  }
  // comfyui (D-13): presente = repo já extraído em ferramentas/comfyui/
  // (requirements.txt ou main.py) E dependências centrais importáveis no Python
  // embutido — uma instalação interrompida deixa o repo sem as dependências.
  // A porta 8188 segue sendo só verificação.
  if (!forcar && await probes.comfyui_repo_presente() && (await probes.comfyui_deps_ok())) return ja_disponivel('comfyui')
  const resultado = await instalar_comfyui(deps, undefined, aoProgresso, undefined, { atualizar: forcar })
  if (!resultado.ok) {
    return status('comfyui', 'falha', `Não foi possível instalar o ComfyUI: ${resultado.erro}. Verifique a rede e o Python embutido e tente de novo.`)
  }
  return status('comfyui', 'ok', 'ComfyUI instalado: repo em ferramentas/comfyui/ e dependências no Python embutido.')
}

// Probes reais para o servidor em dev: raiz do app = cwd do processo (mesma
// convenção do workspace em dev). D-8: as ferramentas vivem em ferramentas/
// dentro do projeto — sem fallback para o PATH nem para instalação do usuário.
export function probes_reais(): ProbesFerramentas {
  const raiz_ferramentas = config_padrao().dir_ferramentas
  const caminho_python = config_padrao().caminho_python
  return {
    ffmpeg_binario: () => {
      const candidatos_app = [
        path.join(raiz_ferramentas, 'ffmpeg', 'ffmpeg.exe'),
        path.join(raiz_ferramentas, 'ffmpeg', 'bin', 'ffmpeg.exe'),
      ]
      for (const caminho of candidatos_app) {
        if (existsSync(caminho)) return caminho
      }
      return null
    },
    ollama_version: async () => {
      try {
        const res = await fetch(`${config_padrao().url_ollama}/api/version`, {
          signal: AbortSignal.timeout(1500),
        })
        if (!res.ok) return null
        const corpo = (await res.json()) as { version?: unknown }
        return typeof corpo.version === 'string' ? corpo.version : null
      } catch {
        return null // sem serviço local: ausente, sem exceção
      }
    },
    python_binario: () => (existsSync(caminho_python) ? caminho_python : null),
    // F2 · T-4 · saúde via /system_stats (service do F2, padrão de timeout curto).
    comfyui_saude: () => verificar_saude(),
    // T-2 · D-13: presença do repo extraído para a idempotência do "instalar"
    // (requirements.txt ou main.py no topo de ferramentas/comfyui/).
    comfyui_repo_presente: () =>
      Promise.resolve(
        existsSync(path.join(raiz_ferramentas, 'comfyui', 'requirements.txt')) ||
          existsSync(path.join(raiz_ferramentas, 'comfyui', 'main.py')),
      ),
    // T-2 · D-13: importabilidade das dependências centrais no Python embutido
    // (o repo pode estar extraído mesmo quando a instalação foi interrompida).
    // Nunca lança; sem python → false.
    comfyui_deps_ok: async () => {
      if (!existsSync(caminho_python)) return false
      return new Promise<boolean>((resolve) => {
        try {
          const checa =
            'import importlib.util as u,sys; sys.exit(0 if all(u.find_spec(m) for m in ("torch","torchvision","aiohttp","av","scipy","sqlalchemy","transformers","safetensors","comfyui_frontend_package")) else 1)'
          const filho = spawn(caminho_python, ['-c', checa], { stdio: ['ignore', 'ignore', 'ignore'] })
          filho.on('error', () => resolve(false))
          filho.on('close', (codigo: number | null) => resolve(codigo === 0))
        } catch {
          resolve(false)
        }
      })
    },
    // ativar-cuda-gpu · T-3.1: o torch importável no Python embutido tem CUDA
    // disponível? Mesma técnica do comfyui_deps_ok (spawn -c, sem python → false,
    // erro/close ≠ 0 → false). Nunca lança.
    comfyui_torch_cuda: async () => {
      if (!existsSync(caminho_python)) return false
      return new Promise<boolean>((resolve) => {
        try {
          const checa = 'import torch,sys; sys.exit(0 if torch.cuda.is_available() else 1)'
          const filho = spawn(caminho_python, ['-c', checa], { stdio: ['ignore', 'ignore', 'ignore'] })
          filho.on('error', () => resolve(false))
          filho.on('close', (codigo: number | null) => resolve(codigo === 0))
        } catch {
          resolve(false)
        }
      })
    },
    // F3 · T-4 · Kokoro-TTS (D-2): pacote importável no Python embutido E
    // voices/ com ao menos um arquivo de pesos. Nunca lança; sem python → false.
    kokoro_presente: async () => {
      if (!existsSync(caminho_python)) return false
      let vozes: string[] = []
      try {
        vozes = readdirSync(path.join(raiz_ferramentas, 'kokoro', 'pesos', 'voices'))
      } catch {
        return false
      }
      if (vozes.length === 0) return false
      return new Promise<boolean>((resolve) => {
        try {
          const checa =
            'import importlib.util as u,sys; sys.exit(0 if (u.find_spec("kokoro_onnx") or u.find_spec("kokoro")) else 1)'
          const filho = spawn(caminho_python, ['-c', checa], { stdio: ['ignore', 'ignore', 'ignore'] })
          filho.on('error', () => resolve(false))
          filho.on('close', (codigo: number | null) => resolve(codigo === 0))
        } catch {
          resolve(false)
        }
      })
    },
    // vozes-gratis 2.6 · sondas reais do VoxCPM2 e do transcritor.
    voz_local: deps_voz_local_reais(),
  }
}
