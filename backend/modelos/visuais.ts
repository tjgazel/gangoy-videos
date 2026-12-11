// Visuais: texto de estilo para o FLUX.2 klein + modo de vídeo + kits exigidos, com o que falta instalar.
// kits-e-motores · 1.5 (D4) · `kits.ts` importa VISUAIS e este módulo importa `estado_kits`: os dois
// só usam o valor importado dentro de funções, então o import circular é seguro.
import type { OpcoesCatalogo } from './catalogo_modelos'
import { estado_kits } from './kits'

export type IdVisual = 'desenho_2d' | 'animacao_3d' | 'realista' | 'livro_ilustrado'

export interface Visual {
  id: IdVisual
  nome: string
  descricao: string
  kits: string[]
  // Texto de estilo (em inglês) que entra no prompt de imagem do FLUX.2 klein.
  estilo_prompt: string
  modo_video: 'ken_burns' | 'movimento'
  modelo_movimento: 'wan' | null
}

export interface KitFaltando {
  id: string
  nome: string
  tamanho_bytes: number
}

export interface VisualComFaltas extends Visual {
  kits_faltando: KitFaltando[]
  tamanho_faltando: number
}

export const VISUAIS: readonly Visual[] = [
  {
    id: 'desenho_2d',
    nome: 'Desenho animado 2D',
    descricao: 'Traço limpo e cores vivas, com câmera em zoom suave.',
    kits: ['imagem'],
    estilo_prompt: '2D cartoon illustration, clean line art, flat vibrant colors',
    modo_video: 'ken_burns',
    modelo_movimento: null,
  },
  {
    id: 'animacao_3d',
    nome: 'Animação 3D',
    descricao: 'Personagens com aparência de animação 3D e movimento real.',
    kits: ['imagem', 'video_ia'],
    estilo_prompt: '3D animated movie render, stylized characters, soft cinematic lighting',
    modo_video: 'movimento',
    modelo_movimento: 'wan',
  },
  {
    id: 'realista',
    nome: 'Realista',
    descricao: 'Imagens com aparência de fotografia e movimento real.',
    kits: ['imagem', 'video_ia'],
    estilo_prompt: 'realistic photograph, natural lighting, sharp detail',
    modo_video: 'movimento',
    modelo_movimento: 'wan',
  },
  {
    id: 'livro_ilustrado',
    nome: 'Livro ilustrado',
    descricao: 'Pintura em aquarela, como num livro infantil.',
    kits: ['imagem'],
    estilo_prompt: "watercolor children's book illustration, soft washes, gentle pastel colors",
    modo_video: 'ken_burns',
    modelo_movimento: null,
  },
]

// O que falta de cada visual são os kits exigidos ainda não completos; o tamanho é o `faltam_bytes` do kit.
export async function listar_visuais(deps: OpcoesCatalogo = {}): Promise<VisualComFaltas[]> {
  const kits = await estado_kits({ raiz: deps.raiz, catalogo: deps.catalogo })
  return VISUAIS.map((v) => {
    const kits_faltando: KitFaltando[] = []
    for (const id of v.kits) {
      const k = kits.find((x) => x.id === id)
      if (k && k.estado !== 'instalado') kits_faltando.push({ id: k.id, nome: k.nome, tamanho_bytes: k.faltam_bytes })
    }
    return { ...v, kits_faltando, tamanho_faltando: kits_faltando.reduce((s, f) => s + f.tamanho_bytes, 0) }
  })
}

// Faixa de duração da cena (s) por modo de vídeo: o ken_burns aguenta cenas longas (movimento suave
// de câmera sobre a imagem); o movimento (vídeo gerado) fica em 3 a 6 s. `pedir_min` é o que o prompt pede.
export function faixa_duracao(modo_video: string): { min: number; max: number; pedir_min: number } {
  return modo_video === 'ken_burns' ? { min: 3, max: 12, pedir_min: 4 } : { min: 3, max: 6, pedir_min: 3 }
}
