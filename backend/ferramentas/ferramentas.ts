// F0 · T-11 · Ferramentas locais (C-5): estado de ffmpeg, Ollama, Python
// embutido, ComfyUI, VoxCPM2 e transcritor + ações verificar/instalar idempotentes.
// - vozes-padrao · 3.5: o Kokoro saiu; `instalar` de `kokoro` é nome desconhecido (400).
// - Probes são injetados: os testes usam fakes, o servidor usa `probes_reais`.
// - D-4: Python embutido vive em `ferramentas/python/`, sem instalação global.
// - D-6: Ollama é detectado, jamais instalado pelo app.
// - T-2 · instalar-ferramentas (D-10 a D-14): o "instalar" de ffmpeg, Python
//   e ComfyUI baixa de verdade em ferramentas/ (módulo instalar_ferramentas)
//   e a mensagem pt-BR descreve o estado ou a falta — nunca vazio. O "instalar"
//   do Ollama é no-op de verificação com a mensagem D-6 (sem download).
import { existsSync } from 'node:fs'
import path from 'node:path'
import { config_padrao } from '../nucleo/config'

// 'http://127.0.0.1:11434' -> '127.0.0.1:11434' (texto das mensagens ao usuário).
function host_de(url: string): string {
  return url.replace(/^https?:\/\//, '')
}
import { spawn } from 'node:child_process'
import { verificar_saude, type SaudePlacasComfyUI } from '../comfyui/servico_comfyui'
import {
  deps_reais as deps_instalar_reais,
  instalar_comfyui,
  instalar_ffmpeg,
  instalar_navegador_render,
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
import {
  caminhos_download,
  deps_download_reais,
  instalar_download,
  sondar_download,
  type CaminhosDownload,
  type DepsDownload,
  type SondaDownload,
} from './instalar_download'

export type NomeFerramenta = 'ffmpeg' | 'ollama' | 'python' | 'comfyui' | 'voxcpm' | 'transcritor' | 'download' | 'navegador_render'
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
  // kits-e-motores · 3.3 · Detecção por placa (opcional): quando presente, manda no
  // "respondendo" (geral) e detalha na mensagem do chip quais placas estão ativas.
  comfyui_saude_placas?(): Promise<SaudePlacasComfyUI>
  // T-2 · D-13: repo já extraído em ferramentas/comfyui/ (requirements.txt ou
  // main.py) — presença para a idempotência do "instalar", não a porta 8188.
  comfyui_repo_presente(): Promise<boolean>
  // T-2 · D-13: dependências centrais importáveis no Python embutido — um repo
  // deixado por uma instalação interrompida não deve bloquear o "instalar".
  comfyui_deps_ok(): Promise<boolean>
  // ativar-cuda-gpu · T-3.1: true quando o torch importável no Python embutido
  // tem `torch.cuda.is_available()`; nunca lança; sem python → false.
  comfyui_torch_cuda(): Promise<boolean>
  // vozes-gratis 2.6 · sondas e instalação do VoxCPM2 e do transcritor. Opcional:
  // probes sem ela (testes antigos) mostram as duas como "ausente", sem rodar nada.
  voz_local?: DepsVozLocal
  caminhos_voz_local?: CaminhosVozLocal
  // estudar-referencias 1.1 · sonda e instalação do yt-dlp + Deno. Opcional: sem ela
  // (testes antigos) a ferramenta aparece como "ausente", sem rodar nada.
  download?: DepsDownload
  caminhos_download?: CaminhosDownload
  // narracao-primeiro 6.1 · executável do Chrome Headless Shell em ferramentas/chrome-headless-shell/.
  // Opcional: sem ela (testes antigos) a ferramenta aparece como "ausente".
  navegador_render_binario?(): string | null
}

export const NOMES_FERRAMENTAS: readonly NomeFerramenta[] = [
  'ffmpeg', 'ollama', 'python', 'comfyui', 'voxcpm', 'transcritor', 'download', 'navegador_render',
]

const ROTULOS: Record<NomeFerramenta, string> = {
  ffmpeg: 'ffmpeg (montagem de vídeo)',
  ollama: 'Ollama (enredo e continuidade)',
  python: 'Python embutido (geração de mídia)',
  comfyui: 'ComfyUI (renderização de imagem e vídeo)',
  voxcpm: 'VoxCPM2 (voz local na GPU)',
  transcritor: 'Transcritor (checagem de pronúncia)',
  download: 'Download de vídeos (estudo de referências)',
  navegador_render: 'Navegador do render (Chrome Headless Shell)',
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

// estudar-referencias 1.1 · sonda do download → chip: pronto = ok; senão ausente.
async function sondar_ferramenta_download(probes: ProbesFerramentas): Promise<SondaDownload | null> {
  if (!probes.download) return null
  return sondar_download(probes.download, probes.caminhos_download ?? caminhos_download())
}

function status_download(sonda: SondaDownload | null): StatusFerramenta {
  if (!sonda) return status('download', 'ausente', `${ROTULOS.download}: sonda não configurada.`)
  if (sonda.estado === 'pronto') return status('download', 'ok', sonda.motivo)
  return status(
    'download',
    'ausente',
    `${sonda.motivo} Use o botão "Instalar": o app instala o yt-dlp numa pasta isolada do Python embutido e baixa o Deno, sem pedir administrador.`,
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
      const por_placa = probes.comfyui_saude_placas ? await probes.comfyui_saude_placas() : null
      const respondendo = por_placa ? por_placa.geral === 'presente' : await probes.comfyui_saude()
      const detalhe = por_placa ? detalhe_placas(por_placa) : ''
      // ativar-cuda-gpu · T-3.1: sub-estado separado do chip de instalação —
      // o torch ativo usa CUDA? Só quando instalado (ausente → null, sem chip).
      const torch_cuda = await probes.comfyui_torch_cuda()
      return respondendo
        ? status('comfyui', 'ok', `ComfyUI instalado e respondendo em ${host_de(config_padrao().url_comfyui)}.${detalhe}`, null, torch_cuda)
        : status(
            'comfyui',
            'ok',
            `ComfyUI instalado em ferramentas/comfyui/ — pronto para iniciar sozinho no carregamento do app (decisão D-1); em máquina sem GPU utilizável ele não inicia (decisão D-7).${detalhe}`,
            null,
            torch_cuda,
          )
    }
    case 'voxcpm':
    case 'transcritor':
      return status_voz_local(nome, await sondar_voz_local(probes, nome))
    case 'download':
      return status_download(await sondar_ferramenta_download(probes))
    case 'navegador_render': {
      const binario = probes.navegador_render_binario?.() ?? null
      return binario
        ? status('navegador_render', 'ok', `Navegador do render detectado em ${exibir_caminho(binario)}.`)
        : status(
            'navegador_render',
            'ausente',
            'Navegador do render não encontrado. Use o botão "Instalar" — o app baixa o Chrome Headless Shell (cerca de 130 MB) em ferramentas/chrome-headless-shell/; sem ele o app não exporta o vídeo final.',
          )
    }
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
  if (nome === 'download') {
    // estudar-referencias 1.1 · idempotente por etapa (pacotes e Deno).
    const sonda = await sondar_ferramenta_download(probes)
    if (!sonda || !probes.download) return status_download(sonda)
    if (sonda.estado === 'pronto' && !forcar) return ja_disponivel('download')
    const resultado = await instalar_download(probes.download, { caminhos: probes.caminhos_download, aoProgresso, forcar })
    if (!resultado.ok) {
      return status('download', 'falha', `Não foi possível instalar: ${resultado.erro}. Verifique a rede e tente de novo.`)
    }
    return status_download(await sondar_ferramenta_download(probes))
  }
  const deps = depsInstalar ?? deps_instalar_reais()
  if (nome === 'navegador_render') {
    // narracao-primeiro 6.1 · presente → no-op; ausente (ou "Atualizar") → baixa e normaliza.
    if (!forcar && probes.navegador_render_binario?.()) return ja_disponivel('navegador_render')
    const resultado = await instalar_navegador_render(deps, undefined, aoProgresso)
    if (!resultado.ok) {
      return status('navegador_render', 'falha', `Não foi possível instalar o navegador do render: ${resultado.erro}. Verifique a rede e tente de novo.`)
    }
    const binario = probes.navegador_render_binario?.() ?? null
    return status('navegador_render', 'ok', binario ? `Navegador do render instalado em ${exibir_caminho(binario)}.` : 'Navegador do render instalado em ferramentas/chrome-headless-shell/.')
  }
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
// kits-e-motores · 3.3 · " Ativo na placa 0; parado na placa 1." (vazio sem placas).
function detalhe_placas(r: SaudePlacasComfyUI): string {
  const grupo = (rotulo: string, placas: string[]): string | null =>
    placas.length === 0 ? null : `${rotulo} ${placas.length === 1 ? 'na placa' : 'nas placas'} ${placas.join(', ')}`
  const ativas = r.placas.filter((p) => p.status === 'presente').map((p) => p.placa)
  const paradas = r.placas.filter((p) => p.status === 'ausente').map((p) => p.placa)
  const partes = [grupo('ativo', ativas), grupo('parado', paradas)].filter((p): p is string => p !== null)
  if (partes.length === 0) return ''
  const texto = partes.join('; ')
  return ` ${texto.charAt(0).toUpperCase()}${texto.slice(1)}.`
}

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
    navegador_render_binario: () => {
      const candidatos = [
        path.join(raiz_ferramentas, 'chrome-headless-shell', 'chrome-headless-shell.exe'),
        path.join(raiz_ferramentas, 'chrome-headless-shell', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
      ]
      return candidatos.find((c) => existsSync(c)) ?? null
    },
    // vozes-gratis 2.6 · sondas reais do VoxCPM2 e do transcritor.
    voz_local: deps_voz_local_reais(),
    // estudar-referencias 1.1 · yt-dlp + Deno em ferramentas/download/.
    download: deps_download_reais(),
  }
}
