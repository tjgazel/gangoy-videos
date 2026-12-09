// movimento-real-comfyui · 2.2 (D10/D11) · Pacotes de pesos de movimento (LTX e Wan): estado de
// instalação, bytes que faltam e a checagem síncrona de pesos antes de enfileirar o vídeo.
import {
  CATALOGO,
  estado_modelo,
  modelo_baixando,
  obter_modelo,
  type OpcoesCatalogo,
  type PacoteMovimento,
} from './catalogo_modelos'
import { config_padrao } from '../nucleo/config'
import { ErroOperacional } from '../nucleo/erros'

export interface PacoteDef {
  id: PacoteMovimento
  nome: string
  // Ids dos arquivos no CATALOGO.
  arquivos: readonly string[]
  // VRAM livre mínima (GB) da GPU do ComfyUI; calibrada na tarefa manual (D10).
  vram_min_gb: number
  // Nós nativos do ComfyUI que o grafo usa (D4/D5).
  nos_exigidos: readonly string[]
}

export const PACOTES: Record<PacoteMovimento, PacoteDef> = {
  ltx: {
    id: 'ltx',
    nome: 'LTX-Video',
    arquivos: ['ltx_distilled_0_9_6', 'ltx_t5xxl_fp8'],
    vram_min_gb: 6,
    nos_exigidos: [
      'CheckpointLoaderSimple', 'CLIPLoader', 'CLIPTextEncode', 'LoadImage', 'LTXVImgToVideo',
      'LTXVConditioning', 'KSamplerSelect', 'LTXVScheduler', 'SamplerCustom', 'VAEDecode', 'SaveWEBM',
    ],
  },
  wan: {
    id: 'wan',
    nome: 'Wan 2.2 5B',
    arquivos: ['wan_ti2v_5b', 'wan_vae', 'wan_umt5_xxl_fp8'],
    vram_min_gb: 9,
    nos_exigidos: [
      'UNETLoader', 'ModelSamplingSD3', 'CLIPLoader', 'VAELoader', 'CLIPTextEncode', 'LoadImage',
      'Wan22ImageToVideoLatent', 'KSampler', 'VAEDecode', 'SaveWEBM',
    ],
  },
}

export type EstadoPacote = 'instalado' | 'parcial' | 'ausente' | 'baixando'
export type EstadoArquivoPacote = 'instalado' | 'ausente' | 'baixando'

export interface ArquivoPacote {
  id: string
  nome: string
  tamanho_bytes: number
  estado: EstadoArquivoPacote
}

export interface ResumoPacote {
  estado: EstadoPacote
  tamanho_bytes: number
  faltam_bytes: number
  arquivos: ArquivoPacote[]
}

export function obter_pacote(id: string): PacoteDef | undefined {
  return Object.prototype.hasOwnProperty.call(PACOTES, id) ? PACOTES[id as PacoteMovimento] : undefined
}

export async function estado_pacote(id: PacoteMovimento, opcoes: OpcoesCatalogo = {}): Promise<ResumoPacote> {
  const catalogo = opcoes.catalogo ?? CATALOGO
  const raiz = opcoes.raiz ?? config_padrao().raiz_app
  const arquivos: ArquivoPacote[] = []
  for (const arquivo_id of PACOTES[id].arquivos) {
    const modelo = obter_modelo(arquivo_id, catalogo)
    const estado: EstadoArquivoPacote = modelo_baixando(arquivo_id, raiz)
      ? 'baixando'
      : await estado_modelo(arquivo_id, { raiz, catalogo })
    arquivos.push({ id: modelo.id, nome: modelo.nome, tamanho_bytes: modelo.tamanho_bytes, estado })
  }
  const tamanho_bytes = arquivos.reduce((s, a) => s + a.tamanho_bytes, 0)
  const faltam_bytes = arquivos.filter((a) => a.estado !== 'instalado').reduce((s, a) => s + a.tamanho_bytes, 0)
  let estado: EstadoPacote
  if (arquivos.some((a) => a.estado === 'baixando')) estado = 'baixando'
  else if (faltam_bytes === 0) estado = 'instalado'
  else estado = faltam_bytes === tamanho_bytes ? 'ausente' : 'parcial'
  return { estado, tamanho_bytes, faltam_bytes, arquivos }
}

function gigas_legivel(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`
}

// Falha com ErroOperacional (422) se faltar peso do pacote; usada antes do 202 do vídeo.
export async function garantir_pesos_movimento(id: PacoteMovimento, opcoes: OpcoesCatalogo = {}): Promise<void> {
  const resumo = await estado_pacote(id, opcoes)
  if (resumo.faltam_bytes === 0) return
  throw new ErroOperacional(
    `Faltam ${gigas_legivel(resumo.faltam_bytes)} de pesos do ${PACOTES[id].nome}.`,
    'Clique em Instalar pesos na etapa Render.',
  )
}
