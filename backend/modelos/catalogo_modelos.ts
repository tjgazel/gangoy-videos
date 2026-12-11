// imagem-real-por-cena · 1.1 (D1) · Catálogo estático de pesos de modelo e
// detecção do que já está instalado no ComfyUI local.
// `raiz` e `catalogo` são injetáveis para teste (pasta temporária, tamanho pequeno).
import { createHash } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import { mkdir, rename, rm, stat, statfs } from 'node:fs/promises'
import path from 'node:path'
import { config_padrao } from '../nucleo/config'
import { deps_reais, type DepsInstalarFerramentas } from '../ferramentas/instalar_ferramentas'
import { ErroOperacional } from '../nucleo/erros'
// Import circular com `kits.ts`: KITS só é lido dentro de `garantir_kit_imagem`.
import { KITS } from './kits'

// kits-e-motores · D2: `mmaudio` = pesos do nó ComfyUI-MMAudio (pasta exigida pelo nó).
export type TipoModelo = 'checkpoint' | 'diffusion_model' | 'text_encoder' | 'vae' | 'lora' | 'mmaudio'

// Pasta (dentro de `models/` do ComfyUI) de cada tipo.
const PASTA_POR_TIPO: Record<TipoModelo, string> = {
  checkpoint: 'checkpoints',
  diffusion_model: 'diffusion_models',
  text_encoder: 'text_encoders',
  vae: 'vae',
  lora: 'loras',
  mmaudio: 'mmaudio',
}

export interface ModeloCatalogo {
  id: string
  nome: string
  tipo: TipoModelo
  arquivo: string
  url: string
  tamanho_bytes: number
  sha256: string
  // Texto para o usuário: efeito visual (imagem) ou papel do arquivo (movimento).
  // Opcionais só para não quebrar os itens de teste de outros arquivos; todo item do CATALOGO real tem os três.
  descricao?: string
  licenca?: string
  // Palavra de ativação do estilo; só LoRA tem (null nos demais).
  gatilho?: string | null
}

export type EstadoModelo = 'instalado' | 'ausente'

export interface OpcoesCatalogo {
  // Raiz do projeto (onde fica `ferramentas/`); padrão: process.cwd().
  raiz?: string
  catalogo?: readonly ModeloCatalogo[]
}

// kits-e-motores · D2 · Só os arquivos dos 4 kits. Tamanho e sha256 da API do Hugging Face
// (tree e HEAD com x-linked-size/x-linked-etag) em 2026-12-10; batem com os arquivos locais.
export const CATALOGO: readonly ModeloCatalogo[] = [
  // Kit imagem · FLUX.2 klein 4B fp8 (black-forest-labs) e VAE do Comfy-Org/Flux-2-Klein-4B (apache-2.0).
  {
    id: 'flux2_klein_4b_fp8',
    nome: 'FLUX.2 klein 4B fp8',
    tipo: 'diffusion_model',
    arquivo: 'flux-2-klein-4b-fp8.safetensors',
    url: 'https://huggingface.co/black-forest-labs/FLUX.2-klein-4b-fp8/resolve/main/flux-2-klein-4b-fp8.safetensors',
    tamanho_bytes: 4070624520,
    sha256: '97ed34fe0567e436200f2faee3939b88f2b5d99f8af2a4dc16532c4245c0ccb6',
    descricao: 'Gera a imagem de cada cena, das referências e da capa a partir do texto, em 4 passos.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'qwen_3_4b',
    nome: 'Qwen3 4B (codificador de texto de imagem)',
    tipo: 'text_encoder',
    arquivo: 'qwen_3_4b.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/resolve/main/split_files/text_encoders/qwen_3_4b.safetensors',
    tamanho_bytes: 8044982048,
    sha256: '6c671498573ac2f7a5501502ccce8d2b08ea6ca2f661c458e708f36b36edfc5a',
    descricao: 'Transforma o texto da cena no condicionamento lido pelo FLUX.2 klein.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'flux2_vae',
    nome: 'VAE do FLUX.2 (flux2-vae)',
    tipo: 'vae',
    arquivo: 'flux2-vae.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/resolve/main/split_files/vae/flux2-vae.safetensors',
    tamanho_bytes: 336211292,
    sha256: '868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3',
    descricao: 'Codifica e decodifica o latente do FLUX.2 klein na imagem final.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  // Kit video_ia · Comfy-Org/Wan-2.2 e Comfy-Org/Wan-2.1 (apache-2.0).
  {
    id: 'wan22_i2v_high_noise_14b_fp8',
    nome: 'Wan 2.2 I2V 14B fp8 (ruído alto)',
    tipo: 'diffusion_model',
    arquivo: 'wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.2/resolve/main/split_files/diffusion_models/wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors',
    tamanho_bytes: 14294742832,
    sha256: '6122e79d55e0f235698d11d657f3b196c5273c830da00b2b013c5a048d5e6a42',
    descricao: 'Primeiro estágio do vídeo a partir da imagem: define o movimento geral.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'wan22_i2v_low_noise_14b_fp8',
    nome: 'Wan 2.2 I2V 14B fp8 (ruído baixo)',
    tipo: 'diffusion_model',
    arquivo: 'wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.2/resolve/main/split_files/diffusion_models/wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors',
    tamanho_bytes: 14294742832,
    sha256: '5471a457b6ac404202a5fbe6c11595a3d5641fc766b00f38763f72303fffc21e',
    descricao: 'Segundo estágio do vídeo: refina os detalhes de cada quadro.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'wan22_lightx2v_4steps_high_noise',
    nome: 'LoRA lightx2v 4 passos (ruído alto)',
    tipo: 'lora',
    arquivo: 'wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.2/resolve/main/split_files/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors',
    tamanho_bytes: 1226977424,
    sha256: 'd176c808d6fc461999b68e321efcb7501b20b8c3797523ed0df14f7d1deff11e',
    descricao: 'Acelera o estágio de ruído alto do Wan para 4 passos.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'wan22_lightx2v_4steps_low_noise',
    nome: 'LoRA lightx2v 4 passos (ruído baixo)',
    tipo: 'lora',
    arquivo: 'wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.2/resolve/main/split_files/loras/wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors',
    tamanho_bytes: 1226977424,
    sha256: '024f21de095bc8fad9809ded3e9e49a2e170dcf27075da8145ba7d60d8aab7f9',
    descricao: 'Acelera o estágio de ruído baixo do Wan para 4 passos.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'wan21_vae',
    nome: 'VAE do Wan 2.1',
    tipo: 'vae',
    arquivo: 'wan_2.1_vae.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.1/resolve/main/split_files/vae/wan_2.1_vae.safetensors',
    tamanho_bytes: 253815318,
    sha256: '2fc39d31359a4b0a64f55876d8ff7fa8d780956ae2cb13463b0223e15148976b',
    descricao: 'Codifica a imagem inicial e decodifica os quadros do vídeo do Wan 14B.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'umt5_xxl_fp8',
    nome: 'UMT5-XXL fp8 (codificador de texto do Wan)',
    tipo: 'text_encoder',
    arquivo: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.1/resolve/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    tamanho_bytes: 6735906897,
    sha256: 'c3355d30191f1f066b26d93fba017ae9809dce6c627dda5f6a66eaa651204f68',
    descricao: 'Transforma o texto de movimento da cena no condicionamento do Wan.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  // Kit base · Comfy-Org/ACE-Step-1.5 (apache-2.0) e Kijai/MMAudio_safetensors (mit).
  {
    id: 'ace_step_15_turbo_aio',
    nome: 'ACE-Step 1.5 turbo (tudo em um)',
    tipo: 'checkpoint',
    arquivo: 'ace_step_1.5_turbo_aio.safetensors',
    url: 'https://huggingface.co/Comfy-Org/ACE-Step-1.5/resolve/main/checkpoints/ace_step_1.5_turbo_aio.safetensors',
    tamanho_bytes: 10025478736,
    sha256: '67b0f43aa5c51c840bd0228e6a935d8ff416ec87e5df2fc0637da17a561252bc',
    descricao: 'Gera a trilha musical do vídeo a partir do texto.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'mmaudio_clip_dfn5b_fp16',
    nome: 'CLIP DFN5B ViT-H/14 384 fp16 (MMAudio)',
    tipo: 'mmaudio',
    arquivo: 'apple_DFN5B-CLIP-ViT-H-14-384_fp16.safetensors',
    url: 'https://huggingface.co/Kijai/MMAudio_safetensors/resolve/main/apple_DFN5B-CLIP-ViT-H-14-384_fp16.safetensors',
    tamanho_bytes: 1973509450,
    sha256: 'd8ad903a79adc2b29bacfeedabfa3d78b03d36d3b4dcb885c0649fe8c5d763cb',
    descricao: 'Lê o conteúdo visual dos quadros para o MMAudio gerar o som da cena.',
    licenca: 'mit',
    gatilho: null,
  },
  {
    id: 'mmaudio_large_44k_v2_fp16',
    nome: 'MMAudio large 44k v2 fp16',
    tipo: 'mmaudio',
    arquivo: 'mmaudio_large_44k_v2_fp16.safetensors',
    url: 'https://huggingface.co/Kijai/MMAudio_safetensors/resolve/main/mmaudio_large_44k_v2_fp16.safetensors',
    tamanho_bytes: 2061198424,
    sha256: 'a61378951ba4e8bfde2e977c0ad8211a7e02e1e92fd6a5b1c258a6464c1d102f',
    descricao: 'Gera os efeitos sonoros sincronizados com o vídeo da cena.',
    licenca: 'mit',
    gatilho: null,
  },
  {
    id: 'mmaudio_synchformer_fp16',
    nome: 'Synchformer fp16 (MMAudio)',
    tipo: 'mmaudio',
    arquivo: 'mmaudio_synchformer_fp16.safetensors',
    url: 'https://huggingface.co/Kijai/MMAudio_safetensors/resolve/main/mmaudio_synchformer_fp16.safetensors',
    tamanho_bytes: 474981098,
    sha256: 'b8d05128c76da6ee88720a89d25a5f86c603589883d02b53f563c3c66afe3581',
    descricao: 'Extrai o ritmo do movimento para alinhar o som aos quadros.',
    licenca: 'mit',
    gatilho: null,
  },
  {
    id: 'mmaudio_vae_44k_fp16',
    nome: 'VAE de áudio 44k fp16 (MMAudio)',
    tipo: 'mmaudio',
    arquivo: 'mmaudio_vae_44k_fp16.safetensors',
    url: 'https://huggingface.co/Kijai/MMAudio_safetensors/resolve/main/mmaudio_vae_44k_fp16.safetensors',
    tamanho_bytes: 610966060,
    sha256: '2598189f081bd10c86975106e5b6e2490168667429a75b52d77671283f245649',
    descricao: 'Decodifica o latente do MMAudio no áudio de 44 kHz.',
    licenca: 'mit',
    gatilho: null,
  },
  // Kit upscale · Comfy-Org/SeedVR2 (apache-2.0).
  {
    id: 'seedvr2_3b_int8',
    nome: 'SeedVR2 3B int8',
    tipo: 'diffusion_model',
    arquivo: 'seedvr2_3b_int8_convrot.safetensors',
    url: 'https://huggingface.co/Comfy-Org/SeedVR2/resolve/main/diffusion_models/seedvr2_3b_int8_convrot.safetensors',
    tamanho_bytes: 3458259704,
    sha256: 'c3dec8bcc5916843a8a858572970597462e1f2dc598d6dfd818f6cd40f53a157',
    descricao: 'Aumenta a resolução e a nitidez de imagens e vídeos.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'seedvr2_ema_vae_fp16',
    nome: 'VAE do SeedVR2 fp16',
    tipo: 'vae',
    arquivo: 'seedvr2_ema_vae_fp16.safetensors',
    url: 'https://huggingface.co/Comfy-Org/SeedVR2/resolve/main/vae/seedvr2_ema_vae_fp16.safetensors',
    tamanho_bytes: 501324814,
    sha256: '20678548f420d98d26f11442d3528f8b8c94e57ee046ef93dbb7633da8612ca1',
    descricao: 'Codifica e decodifica os quadros no upscale do SeedVR2.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
]

export function pasta_modelo(modelo: ModeloCatalogo, raiz: string = config_padrao().raiz_app): string {
  return path.join(raiz, 'ferramentas', 'comfyui', 'models', PASTA_POR_TIPO[modelo.tipo])
}

export function obter_modelo(id: string, catalogo: readonly ModeloCatalogo[] = CATALOGO): ModeloCatalogo {
  const modelo = catalogo.find((m) => m.id === id)
  if (!modelo) throw new Error(`Modelo "${id}" não existe no catálogo.`)
  return modelo
}

// Instalado = arquivo final com o tamanho do catálogo. O `.part` e tamanhos
// diferentes contam como ausente.
export async function estado_modelo(id: string, opcoes: OpcoesCatalogo = {}): Promise<EstadoModelo> {
  const modelo = obter_modelo(id, opcoes.catalogo)
  const arquivo = path.join(pasta_modelo(modelo, opcoes.raiz), modelo.arquivo)
  try {
    const info = await stat(arquivo)
    return info.isFile() && info.size === modelo.tamanho_bytes ? 'instalado' : 'ausente'
  } catch {
    return 'ausente'
  }
}

// ---------------------------------------------------------------------------
// kits-e-motores · 4.5 (D4) · Pesos da imagem pelo kit `imagem` (síncrono: valida antes do 202).
// ---------------------------------------------------------------------------

function arquivo_existe(caminho: string, tamanho?: number): boolean {
  try {
    const info = statSync(caminho)
    return info.isFile() && (tamanho === undefined || info.size === tamanho)
  } catch {
    return false
  }
}

const KIT_IMAGEM = 'imagem'

// kits-e-motores · 4.8 · Confere, antes de enfileirar o render, os arquivos do kit `imagem` (com o
// tamanho do catálogo). Não devolve pesos: o grafo lê o klein do catálogo e não há LoRA (o estilo
// vai por texto no prompt). Faltando arquivo: ErroOperacional (422) citando o kit e a tela Modelos.
export function garantir_kit_imagem(opcoes: OpcoesCatalogo = {}): void {
  const catalogo = opcoes.catalogo ?? CATALOGO
  const kit = KITS.find((k) => k.id === KIT_IMAGEM)!
  const faltam = kit.modelos.filter((id) => {
    const m = catalogo.find((x) => x.id === id)
    return !m || !arquivo_existe(path.join(pasta_modelo(m, opcoes.raiz), m.arquivo), m.tamanho_bytes)
  })
  if (faltam.length > 0) {
    throw new ErroOperacional(
      `O kit ${kit.nome} não está instalado (faltam: ${faltam.join(', ')}).`,
      `Instale o kit ${kit.nome} pela tela Modelos.`,
    )
  }
}
// ---------------------------------------------------------------------------
// 1.2 (D2) · Instalação com `.part`, sha256 e progresso.
// Fora do ExecutorJobs: um Map<id, Promise> garante um download por modelo.
// ---------------------------------------------------------------------------

export type FaseModelo = 'baixando' | 'verificando' | 'concluido' | 'erro'

export interface ProgressoModelo {
  id: string
  fase: FaseModelo
  bytes?: number
  total?: number
  erro?: string
  sugestao?: string
}

export type AoProgressoModelo = (p: ProgressoModelo) => void

export interface DepsModelos extends OpcoesCatalogo {
  baixar?: DepsInstalarFerramentas['baixar']
  // Espaço livre (bytes) na pasta de destino; padrão: fs.statfs.
  espaco_livre?: (pasta: string) => Promise<number>
  // Intervalo mínimo entre eventos na fase `baixando` (padrão 500 ms).
  intervalo_ms?: number
  timeout_ms?: number
}

export const FOLGA_DISCO_BYTES = 1024 ** 3
export const TIMEOUT_MODELO_MS = 6 * 60 * 60_000

const em_andamento = new Map<string, Promise<ProgressoModelo>>()

export function modelo_baixando(id: string, raiz: string = config_padrao().raiz_app): boolean {
  return em_andamento.has(`${raiz}|${id}`)
}

async function espaco_livre_real(pasta: string): Promise<number> {
  const info = await statfs(pasta)
  return Number(info.bavail) * Number(info.bsize)
}

function sha256_do_arquivo(arquivo: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    createReadStream(arquivo)
      .on('data', (parte) => hash.update(parte))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')))
  })
}

function erro_de(id: string, erro: string, sugestao: string): ProgressoModelo {
  return { id, fase: 'erro', erro, sugestao }
}

async function executar_instalacao(
  modelo: ModeloCatalogo,
  deps: DepsModelos,
  ao_progresso: AoProgressoModelo,
): Promise<ProgressoModelo> {
  const pasta = pasta_modelo(modelo, deps.raiz)
  const final = path.join(pasta, modelo.arquivo)
  const parcial = `${final}.part`
  const emitir = (p: Omit<ProgressoModelo, 'id'>): void => ao_progresso({ id: modelo.id, ...p })
  try {
    await mkdir(pasta, { recursive: true })
    const livre = await (deps.espaco_livre ?? espaco_livre_real)(pasta)
    if (livre < modelo.tamanho_bytes + FOLGA_DISCO_BYTES) {
      return erro_de(modelo.id, 'Espaço em disco insuficiente para instalar o modelo.', 'Libere espaço no disco do projeto e tente de novo.')
    }
    const baixar = deps.baixar ?? deps_reais().baixar
    const intervalo = deps.intervalo_ms ?? 500
    let ultimo_emitido = -Infinity
    await baixar(
      modelo.url,
      parcial,
      (bytes, total) => {
        const agora = Date.now()
        const terminou = total !== undefined && bytes >= total
        if (!terminou && agora - ultimo_emitido < intervalo) return
        ultimo_emitido = agora
        emitir({ fase: 'baixando', bytes, total: total ?? modelo.tamanho_bytes })
      },
      { timeout_ms: deps.timeout_ms ?? TIMEOUT_MODELO_MS },
    )
    const tamanho = (await stat(parcial)).size
    if (tamanho !== modelo.tamanho_bytes) {
      await rm(parcial, { force: true })
      return erro_de(modelo.id, `O arquivo baixado tem ${tamanho} bytes, esperado ${modelo.tamanho_bytes}.`, 'Tente instalar de novo.')
    }
    emitir({ fase: 'verificando', bytes: tamanho, total: tamanho })
    const hash = await sha256_do_arquivo(parcial)
    if (hash !== modelo.sha256) {
      await rm(parcial, { force: true })
      return erro_de(modelo.id, 'O arquivo baixado está corrompido (sha256 diferente do esperado).', 'Tente instalar de novo.')
    }
    await rename(parcial, final)
    return { id: modelo.id, fase: 'concluido', bytes: tamanho, total: tamanho }
  } catch (e) {
    await rm(parcial, { force: true }).catch(() => undefined)
    const msg = e instanceof Error ? e.message : String(e)
    return erro_de(modelo.id, `Falha ao instalar o modelo: ${msg}`, 'Verifique a rede e tente de novo.')
  }
}

// Instala o modelo e devolve o evento final (`concluido` ou `erro`); nunca lança.
// Chamada repetida durante o download reusa a mesma promessa.
export function instalar_modelo(
  id: string,
  deps: DepsModelos = {},
  ao_progresso: AoProgressoModelo = () => undefined,
): Promise<ProgressoModelo> {
  const modelo = obter_modelo(id, deps.catalogo)
  const chave = `${deps.raiz ?? config_padrao().raiz_app}|${id}`
  const existente = em_andamento.get(chave)
  if (existente) return existente
  const promessa = executar_instalacao(modelo, deps, (p) => {
    try { ao_progresso(p) } catch { /* ouvinte com falha não derruba o download */ }
  }).then((final) => {
    try { ao_progresso(final) } catch { /* idem */ }
    return final
  }).finally(() => {
    em_andamento.delete(chave)
  })
  em_andamento.set(chave, promessa)
  return promessa
}
