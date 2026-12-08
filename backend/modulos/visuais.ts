// Visuais: combinações prontas de checkpoint + LoRA + modo de vídeo, com o que falta instalar.
import { CATALOGO, estado_modelo, obter_modelo, type OpcoesCatalogo, type PacoteMovimento } from './catalogo_modelos'
import { estado_pacote } from './pacotes_movimento'

export type IdVisual = 'desenho_2d' | 'animacao_3d' | 'realista' | 'livro_ilustrado'

export interface Visual {
  id: IdVisual
  nome: string
  descricao: string
  checkpoint: string
  lora: string | null
  modo_video: 'ken_burns' | 'movimento'
  modelo_movimento: PacoteMovimento | null
}

export interface ItemFaltando {
  id: string
  nome: string
  tamanho_bytes: number
}

export interface VisualComFaltas extends Visual {
  faltando: ItemFaltando[]
  tamanho_faltando: number
}

export const VISUAIS: readonly Visual[] = [
  {
    id: 'desenho_2d',
    nome: 'Desenho animado 2D',
    descricao: 'Traço limpo e cores vivas, com câmera em zoom suave.',
    checkpoint: 'sdxl_base_1_0',
    lora: 'lora_cute_cartoon',
    modo_video: 'ken_burns',
    modelo_movimento: null,
  },
  {
    id: 'animacao_3d',
    nome: 'Animação 3D',
    descricao: 'Personagens com aparência de animação 3D e movimento real.',
    checkpoint: 'sdxl_base_1_0',
    lora: 'lora_render_3d',
    modo_video: 'movimento',
    modelo_movimento: 'ltx',
  },
  {
    id: 'realista',
    nome: 'Realista',
    descricao: 'Imagens com aparência de fotografia e movimento real.',
    checkpoint: 'realvisxl_v5',
    lora: null,
    modo_video: 'movimento',
    modelo_movimento: 'ltx',
  },
  {
    id: 'livro_ilustrado',
    nome: 'Livro ilustrado',
    descricao: 'Pintura em aquarela, como num livro infantil.',
    checkpoint: 'sdxl_base_1_0',
    lora: 'lora_aquarela',
    modo_video: 'ken_burns',
    modelo_movimento: null,
  },
]

export async function listar_visuais(deps: OpcoesCatalogo = {}): Promise<VisualComFaltas[]> {
  const catalogo = deps.catalogo ?? CATALOGO
  const resultado: VisualComFaltas[] = []
  for (const v of VISUAIS) {
    const faltando: ItemFaltando[] = []
    for (const id of [v.checkpoint, v.lora]) {
      if (!id) continue
      const m = obter_modelo(id, catalogo)
      if ((await estado_modelo(id, deps)) !== 'instalado') {
        faltando.push({ id: m.id, nome: m.nome, tamanho_bytes: m.tamanho_bytes })
      }
    }
    if (v.modo_video === 'movimento' && v.modelo_movimento) {
      const pacote = await estado_pacote(v.modelo_movimento, deps)
      for (const a of pacote.arquivos) {
        if (a.estado !== 'instalado') faltando.push({ id: a.id, nome: a.nome, tamanho_bytes: a.tamanho_bytes })
      }
    }
    resultado.push({ ...v, faltando, tamanho_faltando: faltando.reduce((s, f) => s + f.tamanho_bytes, 0) })
  }
  return resultado
}

// Faixa de duração da cena (s) por modo de vídeo: o ken_burns aguenta cenas longas (movimento suave
// de câmera sobre a imagem); o movimento (vídeo gerado) fica em 3 a 6 s. `pedir_min` é o que o prompt pede.
export function faixa_duracao(modo_video: string): { min: number; max: number; pedir_min: number } {
  return modo_video === 'ken_burns' ? { min: 3, max: 12, pedir_min: 4 } : { min: 3, max: 6, pedir_min: 3 }
}
