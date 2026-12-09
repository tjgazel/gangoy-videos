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

export type TipoModelo = 'checkpoint' | 'diffusion_model' | 'text_encoder' | 'vae' | 'lora'
export type PacoteMovimento = 'ltx' | 'wan'

// Pasta (dentro de `models/` do ComfyUI) de cada tipo.
const PASTA_POR_TIPO: Record<TipoModelo, string> = {
  checkpoint: 'checkpoints',
  diffusion_model: 'diffusion_models',
  text_encoder: 'text_encoders',
  vae: 'vae',
  lora: 'loras',
}

export interface ModeloCatalogo {
  id: string
  nome: string
  tipo: TipoModelo
  // movimento-real-comfyui · D11: pacote de pesos de movimento a que o arquivo pertence.
  pacote?: PacoteMovimento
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

// Conferido com `curl -sI` (x-linked-size e x-linked-etag) em 2026-11-20.
export const CATALOGO: readonly ModeloCatalogo[] = [
  {
    id: 'sdxl_base_1_0',
    nome: 'Stable Diffusion XL Base 1.0',
    tipo: 'checkpoint',
    arquivo: 'sd_xl_base_1.0.safetensors',
    url: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors',
    tamanho_bytes: 6938078334,
    sha256: '31e35c80fc4829d14f90153f4c74cd59c90b779f6afe05a74cd6120b893f7e5b',
    descricao: 'Modelo base, versátil e bom ponto de partida, com menos detalhe em rostos e mãos que os ajustados.',
    licenca: 'openrail++',
    gatilho: null,
  },
  // movimento-real-comfyui · D11 · Pesos de movimento (HEAD do Hugging Face em 2026-11-20).
  {
    id: 'ltx_distilled_0_9_6',
    nome: 'LTX-Video 2B 0.9.6 distilled',
    tipo: 'checkpoint',
    pacote: 'ltx',
    arquivo: 'ltxv-2b-0.9.6-distilled-04-25.safetensors',
    url: 'https://huggingface.co/Lightricks/LTX-Video/resolve/main/ltxv-2b-0.9.6-distilled-04-25.safetensors',
    tamanho_bytes: 6340744028,
    sha256: '94891bd4bd08de30d484befbfc54fdcffe6d1596a131baad700b9baa5e1de86b',
    descricao: 'Gera o vídeo curto de cada cena a partir da imagem, rápido e leve.',
    licenca: 'ltxv-open-weights (licença própria da Lightricks)',
    gatilho: null,
  },
  {
    id: 'ltx_t5xxl_fp8',
    nome: 'T5-XXL fp8 (codificador de texto do LTX)',
    tipo: 'text_encoder',
    pacote: 'ltx',
    arquivo: 't5xxl_fp8_e4m3fn_scaled.safetensors',
    url: 'https://huggingface.co/comfyanonymous/flux_text_encoders/resolve/main/t5xxl_fp8_e4m3fn_scaled.safetensors',
    tamanho_bytes: 5157348688,
    sha256: 'a498f0485dc9536735258018417c3fd7758dc3bccc0a645feaa472b34955557a',
    descricao: 'Lê o texto do pedido e o entrega ao LTX-Video.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'wan_ti2v_5b',
    nome: 'Wan 2.2 TI2V 5B (fp16)',
    tipo: 'diffusion_model',
    pacote: 'wan',
    arquivo: 'wan2.2_ti2v_5B_fp16.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.2/resolve/main/split_files/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors',
    tamanho_bytes: 9999658848,
    sha256: '456f901338bd9eadbded3828b819109a9b68e8a525ca5cf8d0049a69fcfeca1e',
    descricao: 'Gera o vídeo de cada cena a partir da imagem, com movimento mais natural.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'wan_vae',
    nome: 'Wan 2.2 VAE',
    tipo: 'vae',
    pacote: 'wan',
    arquivo: 'wan2.2_vae.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.2/resolve/main/split_files/vae/wan2.2_vae.safetensors',
    tamanho_bytes: 1409400960,
    sha256: 'e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156',
    descricao: 'Converte o resultado do Wan em imagens de vídeo.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  {
    id: 'wan_umt5_xxl_fp8',
    nome: 'UMT5-XXL fp8 (codificador de texto do Wan)',
    tipo: 'text_encoder',
    pacote: 'wan',
    arquivo: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    url: 'https://huggingface.co/Comfy-Org/Wan-2.1/resolve/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    tamanho_bytes: 6735906897,
    sha256: 'c3355d30191f1f066b26d93fba017ae9809dce6c627dda5f6a66eaa651204f68',
    descricao: 'Lê o texto do pedido e o entrega ao Wan.',
    licenca: 'apache-2.0',
    gatilho: null,
  },
  // Estilos de imagem (checkpoints e LoRAs para SDXL).
  {
    id: 'realvisxl_v5',
    nome: 'RealVisXL V5',
    tipo: 'checkpoint',
    arquivo: 'RealVisXL_V5.0_fp16.safetensors',
    url: 'https://huggingface.co/SG161222/RealVisXL_V5.0/resolve/main/RealVisXL_V5.0_fp16.safetensors',
    tamanho_bytes: 6938065488,
    sha256: '6a35a7855770ae9820a3c931d4964c3817b6d9e3c6f9c4dabb5b3a94e5643b80',
    descricao: 'Realista: pessoas e lugares com aparência de foto.',
    licenca: 'openrail++',
    gatilho: null,
  },
  {
    id: 'juggernaut_xl_v9',
    nome: 'Juggernaut XL v9',
    tipo: 'checkpoint',
    arquivo: 'Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors',
    url: 'https://huggingface.co/RunDiffusion/Juggernaut-XL-v9/resolve/main/Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors',
    tamanho_bytes: 7105348188,
    sha256: 'c9e3e68f89b8e38689e1097d4be4573cf308de4e3fd044c64ca697bdb4aa8bca',
    descricao: 'Fotográfico e cinematográfico, com luz dramática.',
    licenca: 'creativeml-openrail-m',
    gatilho: null,
  },
  {
    id: 'animagine_xl_4',
    nome: 'Animagine XL 4.0',
    tipo: 'checkpoint',
    arquivo: 'animagine-xl-4.0-opt.safetensors',
    url: 'https://huggingface.co/cagliostrolab/animagine-xl-4.0/resolve/main/animagine-xl-4.0-opt.safetensors',
    tamanho_bytes: 6938350040,
    sha256: '6327eca98bfb6538dd7a4edce22484a1bbc57a8cff6b11d075d40da1afb847ac',
    descricao: 'Anime; funciona melhor com prompts curtos em tags.',
    licenca: 'openrail++',
    gatilho: null,
  },
  {
    id: 'lora_render_3d',
    nome: 'Render 3D',
    tipo: 'lora',
    arquivo: '3d_render_style_xl.safetensors',
    url: 'https://huggingface.co/goofyai/3d_render_style_xl/resolve/main/3d_render_style_xl.safetensors',
    tamanho_bytes: 85450700,
    sha256: '393de3e04d956b13ac1a41c3a932e196330ad03d7a70abc2a174d911376ec397',
    descricao: 'Personagens e cenários com aparência de animação 3D.',
    licenca: 'apache-2.0',
    gatilho: '3d style, 3d render',
  },
  {
    id: 'lora_aquarela',
    nome: 'Aquarela',
    tipo: 'lora',
    arquivo: 'watercolor_v1_sdxl.safetensors',
    url: 'https://huggingface.co/ostris/watercolor_style_lora_sdxl/resolve/main/watercolor_v1_sdxl.safetensors',
    tamanho_bytes: 11860808,
    sha256: 'd375ae7e68e1377305c168b0550a0fda33925421f570f87870fb19278786e9ac',
    descricao: 'Pintura em aquarela, com cores suaves e bordas manchadas.',
    licenca: 'apache-2.0',
    gatilho: 'watercolor painting',
  },
  {
    id: 'lora_pixel_art',
    nome: 'Pixel art',
    tipo: 'lora',
    arquivo: 'pixel-art-xl.safetensors',
    url: 'https://huggingface.co/nerijs/pixel-art-xl/resolve/main/pixel-art-xl.safetensors',
    tamanho_bytes: 170543052,
    sha256: '4234637cb80c998f41e348e6a6cb6bc20d8d038b2b0f256b6129b3b5e353eef7',
    descricao: 'Visual de jogo antigo, com pixels grandes.',
    licenca: 'creativeml-openrail-m',
    gatilho: 'pixel art',
  },
  {
    id: 'lora_papercut',
    nome: 'Recorte de papel',
    tipo: 'lora',
    arquivo: 'papercut.safetensors',
    url: 'https://huggingface.co/TheLastBen/Papercut_SDXL/resolve/main/papercut.safetensors',
    tamanho_bytes: 340786114,
    sha256: '98f1729d858e7bf719283797e45661337ce915941b83260026e157d94963c402',
    descricao: 'Figuras de papel recortado em camadas.',
    licenca: 'creativeml-openrail-m',
    gatilho: 'papercut',
  },
  {
    id: 'lora_giz_de_cera',
    nome: 'Giz de cera',
    tipo: 'lora',
    arquivo: 'crayons_v1_sdxl.safetensors',
    url: 'https://huggingface.co/ostris/crayon_style_lora_sdxl/resolve/main/crayons_v1_sdxl.safetensors',
    tamanho_bytes: 48101644,
    sha256: 'f620948d05bc064567a73adf6c2decab184ddbae3fb9602fb3fcb1136dbda93b',
    descricao: 'Desenho infantil com giz de cera.',
    licenca: 'apache-2.0',
    gatilho: 'crayon drawing',
  },
  {
    id: 'lora_cute_cartoon',
    nome: 'Desenho animado (Cute Cartoon)',
    tipo: 'lora',
    arquivo: 'CuteCartoonRedmond-CuteCartoon-CuteCartoonAF.safetensors',
    url: 'https://huggingface.co/artificialguybr/CuteCartoonRedmond-V2/resolve/main/CuteCartoonRedmond-CuteCartoon-CuteCartoonAF.safetensors',
    tamanho_bytes: 170540036,
    sha256: 'a0d1360609bfc7bdb19e1180fd36f762d9e8765bf7accabff36f627c5414d7b9',
    descricao: 'Desenho animado 2D, traço limpo e cores vivas.',
    licenca: 'creativeml-openrail-m',
    gatilho: 'CuteCartoonAF, Cute Cartoon',
  },
]

export function pasta_checkpoints(raiz: string = config_padrao().raiz_app): string {
  return path.join(raiz, 'ferramentas', 'comfyui', 'models', 'checkpoints')
}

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
// 3.2 (D3) · Checkpoint do projeto e pesos exigidos pelo render (síncrono: valida antes do 202).
// ---------------------------------------------------------------------------

export function pasta_loras(raiz: string = config_padrao().raiz_app): string {
  return path.join(raiz, 'ferramentas', 'comfyui', 'models', 'loras')
}

function arquivo_existe(caminho: string, tamanho?: number): boolean {
  try {
    const info = statSync(caminho)
    return info.isFile() && (tamanho === undefined || info.size === tamanho)
  } catch {
    return false
  }
}

// `arquivo` de cada item `checkpoint` do catálogo, na ordem do catálogo.
export function arquivos_checkpoint(opcoes: OpcoesCatalogo = {}): string[] {
  return (opcoes.catalogo ?? CATALOGO).filter((m) => m.tipo === 'checkpoint' && !m.pacote).map((m) => m.arquivo)
}

// Item do catálogo pelo nome do arquivo, ou null.
export function item_por_arquivo(arquivo: string | null, opcoes: OpcoesCatalogo = {}): ModeloCatalogo | null {
  if (!arquivo) return null
  return (opcoes.catalogo ?? CATALOGO).find((m) => m.arquivo === arquivo) ?? null
}

// Palavra de ativação da LoRA de estilo `arquivo`; null se não for LoRA do catálogo.
export function gatilho_do_estilo(arquivo: string | null, opcoes: OpcoesCatalogo = {}): string | null {
  const m = item_por_arquivo(arquivo, opcoes)
  return m && m.tipo === 'lora' ? (m.gatilho ?? null) : null
}

// Primeiro checkpoint do catálogo instalado (arquivo com o tamanho do catálogo), ou null.
export function primeiro_checkpoint_instalado(opcoes: OpcoesCatalogo = {}): string | null {
  const catalogo = opcoes.catalogo ?? CATALOGO
  const achado = catalogo.find(
    (m) =>
      m.tipo === 'checkpoint' &&
      !m.pacote &&
      arquivo_existe(path.join(pasta_modelo(m, opcoes.raiz), m.arquivo), m.tamanho_bytes),
  )
  return achado?.arquivo ?? null
}

export interface PesosRender {
  checkpoint: string
  lora: string | null
}

// Confere, antes de enfileirar o render, que o checkpoint (o do projeto ou, se nulo, o primeiro
// instalado) e o LoRA (`estilo`) existem nas pastas do ComfyUI. Falha com ErroOperacional (422).
export function resolver_pesos_render(
  projeto: { checkpoint: string | null; estilo?: string | null },
  opcoes: OpcoesCatalogo = {},
): PesosRender {
  const SUGESTAO_CHECKPOINT = 'instale em Sistema › Modelos'
  const checkpoint = projeto.checkpoint ?? primeiro_checkpoint_instalado(opcoes)
  if (!checkpoint) {
    throw new ErroOperacional('Nenhum checkpoint de imagem está instalado.', SUGESTAO_CHECKPOINT)
  }
  const pasta = pasta_checkpoints(opcoes.raiz)
  if (!arquivo_existe(path.join(pasta, checkpoint))) {
    throw new ErroOperacional(`O checkpoint "${checkpoint}" não está instalado.`, SUGESTAO_CHECKPOINT)
  }
  const lora = projeto.estilo ?? null
  if (lora && !arquivo_existe(path.join(pasta_loras(opcoes.raiz), lora))) {
    throw new ErroOperacional(
      `O estilo (LoRA) "${lora}" não está na pasta de LoRAs do ComfyUI.`,
      'Copie o arquivo para ferramentas/comfyui/models/loras ou troque o estilo do projeto.',
    )
  }
  return { checkpoint, lora }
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
