// narracao-primeiro · 4.2 · D1/D3/D4 · Montagem da linha do tempo pela narração (função pura, sem banco nem disco).
// Cada cena vai do início da sua fala ao início da fala seguinte; a última termina na fala mais a pausa final.
import {
  ALTURA_LINHA_DO_TEMPO,
  FPS_LINHA_DO_TEMPO,
  LARGURA_LINHA_DO_TEMPO,
  VERSAO_LINHA_DO_TEMPO,
  type EstiloLegenda,
  type ItemCena,
  type ItemNarracao,
  type LinhaDoTempo,
  type VisualCena,
} from '../../compartilhado/contratos/linha_do_tempo'
import { escolher_movimento } from '../midia/ken_burns'
import { montar_legenda_palavras, type PalavraFala } from './legenda_palavras'

export const PAUSA_ENTRE_CENAS_S = 0.4
export const PAUSA_FINAL_S = 0.4

export interface CenaParaMontar {
  cena_id: string
  numero: number
  texto_falado: string | null
  audio: { arquivo: string; duracao_s: number; palavras: PalavraFala[] | null } | null
  imagem: string | null
  // Vídeo de movimento por IA da cena (não o Ken Burns da montagem antiga).
  video: { arquivo: string; duracao_s: number } | null
  // Semente do movimento Ken Burns; padrão: o cena_id.
  seed?: string
}

export interface OpcoesMontagem {
  duracao_cena_s: number
  estilo_legenda: EstiloLegenda
  pausa_s?: number
  pausa_final_s?: number
}

// Evita ruído de ponto flutuante (0,1 + 0,2): tempos com 6 casas.
const arred = (n: number): number => Math.round(n * 1e6) / 1e6

function visual_da(c: CenaParaMontar, duracao_s: number): VisualCena {
  if (c.video) return { tipo: 'video', arquivo: c.video.arquivo, congelar_final: c.video.duracao_s < duracao_s }
  if (c.imagem) return { tipo: 'imagem', arquivo: c.imagem, movimento: escolher_movimento(c.seed ?? c.cena_id) }
  return { tipo: 'espera', numero: c.numero }
}

// Pressupõe que `pendencias_narracao` já foi tratada: cena com fala sem áudio é tratada como silenciosa.
export function montar_linha_do_tempo(cenas: CenaParaMontar[], opcoes: OpcoesMontagem): LinhaDoTempo {
  const pausa = opcoes.pausa_s ?? PAUSA_ENTRE_CENAS_S
  const pausa_final = opcoes.pausa_final_s ?? PAUSA_FINAL_S
  const narracao: ItemNarracao[] = []
  const itens_cena: ItemCena[] = []
  const para_legenda: { cena_id: string; inicio_s: number; palavras: PalavraFala[] }[] = []
  let cursor = 0
  cenas.forEach((c, i) => {
    const inicio = arred(cursor)
    const ultima = i === cenas.length - 1
    let fim: number
    if (c.audio && c.texto_falado?.trim()) {
      narracao.push({
        id: `narracao-${c.cena_id}`,
        cena_id: c.cena_id,
        arquivo: c.audio.arquivo,
        inicio_s: inicio,
        fim_s: arred(cursor + c.audio.duracao_s),
        volume: 1,
      })
      if (c.audio.palavras?.length) para_legenda.push({ cena_id: c.cena_id, inicio_s: inicio, palavras: c.audio.palavras })
      fim = arred(cursor + c.audio.duracao_s + (ultima ? pausa_final : pausa))
    } else {
      fim = arred(cursor + opcoes.duracao_cena_s)
    }
    itens_cena.push({ id: `cena-${c.cena_id}`, cena_id: c.cena_id, inicio_s: inicio, fim_s: fim, visual: visual_da(c, fim - inicio) })
    cursor = fim
  })
  return {
    versao: VERSAO_LINHA_DO_TEMPO,
    fps: FPS_LINHA_DO_TEMPO,
    largura: LARGURA_LINHA_DO_TEMPO,
    altura: ALTURA_LINHA_DO_TEMPO,
    duracao_s: arred(cursor),
    estilo_legenda: opcoes.estilo_legenda,
    trilhas: [
      { id: 'narracao', tipo: 'narracao', itens: narracao },
      { id: 'cenas', tipo: 'cenas', itens: itens_cena },
      { id: 'legenda', tipo: 'legenda', itens: montar_legenda_palavras(para_legenda, opcoes.estilo_legenda.max_palavras) },
    ],
  }
}
