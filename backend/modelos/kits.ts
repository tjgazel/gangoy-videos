// kits-e-motores · 1.2 (D1/D3) · Kits = listas de ids do CATALOGO mais nós customizados do ComfyUI.
// O estado do kit é derivado de `estado_modelo` de cada id e da presença da pasta de cada nó.
// `raiz`, `catalogo` e `kits` são injetáveis para teste.
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { config_padrao } from '../nucleo/config'
import { ErroOperacional } from '../nucleo/erros'
import { CATALOGO, estado_modelo, modelo_baixando, obter_modelo, type ModeloCatalogo } from './catalogo_modelos'
import { VISUAIS } from './visuais'
import type { KitComEstado } from '../../compartilhado/contratos/modelos'

export interface NoCustomizado {
  nome: string
  repo: string
  commit: string
  pasta: string
}

export interface Kit {
  id: string
  nome: string
  descricao: string
  modelos: string[]
  nos: NoCustomizado[]
}

export const KITS: readonly Kit[] = [
  {
    id: 'imagem',
    nome: 'Imagem',
    descricao: 'Gera a imagem de cada cena com o FLUX.2 klein 4B. Todo visual precisa deste kit.',
    modelos: ['flux2_klein_4b_fp8', 'qwen_3_4b', 'flux2_vae'],
    nos: [],
  },
  {
    id: 'video_ia',
    nome: 'Vídeo por IA',
    descricao: 'Dá movimento real às cenas com o Wan 2.2 14B (imagem para vídeo, 4 passos).',
    modelos: [
      'wan22_i2v_high_noise_14b_fp8',
      'wan22_i2v_low_noise_14b_fp8',
      'wan22_lightx2v_4steps_high_noise',
      'wan22_lightx2v_4steps_low_noise',
      'wan21_vae',
      'umt5_xxl_fp8',
    ],
    nos: [],
  },
  {
    id: 'base',
    nome: 'Base de áudio',
    descricao: 'Música com o ACE-Step 1.5 e efeitos sonoros com o MMAudio.',
    modelos: [
      'ace_step_15_turbo_aio',
      'mmaudio_clip_dfn5b_fp16',
      'mmaudio_large_44k_v2_fp16',
      'mmaudio_synchformer_fp16',
      'mmaudio_vae_44k_fp16',
    ],
    nos: [
      {
        nome: 'ComfyUI-MMAudio',
        repo: 'https://github.com/kijai/ComfyUI-MMAudio',
        commit: '8eaeb72',
        pasta: 'ComfyUI-MMAudio',
      },
    ],
  },
  {
    id: 'upscale',
    nome: 'Aumento de resolução',
    descricao: 'Aumenta a resolução dos vídeos com o SeedVR2 3B.',
    modelos: ['seedvr2_3b_int8', 'seedvr2_ema_vae_fp16'],
    nos: [],
  },
]

export interface OpcoesKits {
  raiz?: string
  catalogo?: readonly ModeloCatalogo[]
  kits?: readonly Kit[]
}

export function obter_kit(id: string, kits: readonly Kit[] = KITS): Kit {
  const kit = kits.find((k) => k.id === id)
  if (!kit) throw new Error(`Kit "${id}" não existe.`)
  return kit
}

export function pasta_no(no: NoCustomizado, raiz: string = config_padrao().raiz_app): string {
  return path.join(raiz, 'ferramentas', 'comfyui', 'custom_nodes', no.pasta)
}

async function pasta_existe(caminho: string): Promise<boolean> {
  try {
    return (await stat(caminho)).isDirectory()
  } catch {
    return false
  }
}

// Visuais que exigem o kit (campo `kits` de visuais.ts; usado só dentro de função por causa do import circular).
function visuais_do_kit(id: string): string[] {
  return VISUAIS.filter((v) => v.kits.includes(id)).map((v) => v.id)
}

export async function estado_kits(opcoes: OpcoesKits = {}): Promise<KitComEstado[]> {
  const raiz = opcoes.raiz ?? config_padrao().raiz_app
  const catalogo = opcoes.catalogo ?? CATALOGO
  const resultado: KitComEstado[] = []
  for (const kit of opcoes.kits ?? KITS) {
    const arquivos = []
    for (const id of kit.modelos) {
      const m = obter_modelo(id, catalogo)
      const estado = modelo_baixando(id, raiz) ? 'baixando' : await estado_modelo(id, { raiz, catalogo })
      arquivos.push({ id, nome: m.nome, tamanho_bytes: m.tamanho_bytes, estado } as const)
    }
    const nos = []
    for (const no of kit.nos) {
      const estado = (await pasta_existe(pasta_no(no, raiz))) ? 'instalado' : 'ausente'
      nos.push({ nome: no.nome, estado } as const)
    }
    const tamanho_total = arquivos.reduce((s, a) => s + a.tamanho_bytes, 0)
    const faltam_bytes = arquivos.filter((a) => a.estado !== 'instalado').reduce((s, a) => s + a.tamanho_bytes, 0)
    const presentes = arquivos.filter((a) => a.estado === 'instalado').length + nos.filter((n) => n.estado === 'instalado').length
    const total = arquivos.length + nos.length
    const estado = arquivos.some((a) => a.estado === 'baixando')
      ? 'baixando'
      : presentes === total
        ? 'instalado'
        : presentes === 0
          ? 'ausente'
          : 'parcial'
    resultado.push({
      id: kit.id,
      nome: kit.nome,
      descricao: kit.descricao,
      arquivos,
      nos,
      tamanho_total,
      faltam_bytes,
      visuais: visuais_do_kit(kit.id),
      estado,
    })
  }
  return resultado
}

// "1,5 GB" (MB abaixo de 1 GB, bytes abaixo de 1 MB), com vírgula decimal.
export function formatar_bytes(bytes: number): string {
  const gb = bytes / 1024 ** 3
  if (gb >= 1) return `${gb.toFixed(1).replace('.', ',')} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1).replace('.', ',')} MB`
  return `${bytes} bytes`
}

// kits-e-motores · 1.6/2.4 · Checagem antes do envio: kit não instalado = 422 citando o nome do
// kit e o tamanho que falta baixar (`faltam_bytes`; só nós ausentes = mensagem sem tamanho).
export async function garantir_kit(id: string, opcoes: OpcoesKits = {}): Promise<void> {
  const kit = obter_kit(id, opcoes.kits ?? KITS)
  const [resumo] = await estado_kits({ ...opcoes, kits: [kit] })
  if (resumo.estado === 'instalado') return
  const falta = resumo.faltam_bytes > 0 ? `: faltam ${formatar_bytes(resumo.faltam_bytes)}` : ''
  throw new ErroOperacional(
    `O kit ${kit.nome} não está instalado${falta}.`,
    `Instale o kit ${kit.nome} pela tela Modelos.`,
  )
}
