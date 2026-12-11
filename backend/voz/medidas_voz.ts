// vozes-automaticas · 2.3 · Medidas das vozes e referências do timbre (design D3).
// Ordem de busca das medidas de uma voz em uso: coluna `vozes_locais.medidas` → arquivo do pacote
// (`banco/vozes_padrao/medidas.json`, só vozes padrão) → medir agora (sintetiza a frase neutra com
// a voz, mede e grava na coluna: cada voz é medida uma vez só). Voz que não pôde ser medida é
// ignorada. A estatística do z-score vem das vozes padrão do mesmo idioma e gênero; sem o arquivo
// (ou com menos de duas vozes), as referências ficam indisponíveis (null).
import { readFileSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import { FRASE_NEUTRA } from '../../compartilhado/contratos'
import { VOZES_PADRAO, id_voz_padrao, type VozPadrao } from '../../compartilhado/contratos/vozes_padrao'
import type { EstatisticaTimbre, PedidoChecagem, ReferenciasTimbre, VozDeReferencia } from './checagem_voz'
import { TAMANHO_MFCC, validar_medidas, type MedidasVoz, type MedidorVoz } from './medidor_voz'

const PREFIXO_VOXCPM = 'voxcpm/'

export interface MedidasPadrao { versao: number; vozes: Record<string, MedidasVoz> }

export function ler_medidas_voz(banco: DatabaseSync, voz_id: string): MedidasVoz | null {
  const linha = banco.prepare('SELECT medidas FROM vozes_locais WHERE id = ?').get(voz_id) as { medidas: string | null } | undefined
  if (!linha?.medidas) return null
  try { return validar_medidas(JSON.parse(linha.medidas)) } catch { return null }
}

export function gravar_medidas_voz(banco: DatabaseSync, voz_id: string, medidas: MedidasVoz): void {
  banco.prepare('UPDATE vozes_locais SET medidas = ? WHERE id = ?').run(JSON.stringify(medidas), voz_id)
}

/** Lê `medidas.json` do pacote; ausente ou fora do formato = null. */
export function carregar_medidas_padrao(arquivo: string): MedidasPadrao | null {
  try {
    const corpo = JSON.parse(readFileSync(arquivo, 'utf8')) as { versao?: unknown; vozes?: unknown }
    if (!corpo || typeof corpo.vozes !== 'object' || corpo.vozes === null) return null
    const vozes: Record<string, MedidasVoz> = {}
    for (const [id, v] of Object.entries(corpo.vozes as Record<string, unknown>)) {
      const m = validar_medidas({ duracao_s: 0, ...(v as object) })
      if (m) vozes[id] = m
    }
    return { versao: typeof corpo.versao === 'number' ? corpo.versao : 1, vozes }
  } catch { return null }
}

/** Média e desvio (populacional) de cada dimensão do MFCC das vozes padrão do idioma e gênero. */
export function estatistica_referencia(
  padrao: MedidasPadrao,
  idioma: string | null,
  genero: string,
  lista: readonly VozPadrao[] = VOZES_PADRAO,
): EstatisticaTimbre | null {
  const vetores = lista
    .filter((v) => v.genero === genero && (idioma === null || v.idioma === idioma))
    .map((v) => padrao.vozes[id_voz_padrao(v.chave)]?.mfcc)
    .filter((m): m is number[] => Array.isArray(m))
  if (vetores.length < 2) return null
  const media = Array.from({ length: TAMANHO_MFCC }, (_, d) => vetores.reduce((s, v) => s + v[d], 0) / vetores.length)
  const desvio = media.map((m, d) => Math.sqrt(vetores.reduce((s, v) => s + (v[d] - m) ** 2, 0) / vetores.length))
  return { media, desvio }
}

export interface DepsReferenciasTimbre {
  banco: DatabaseSync
  arquivo_medidas_padrao: string
  medidor: MedidorVoz
  /** Sintetiza a frase neutra com a voz; devolve o WAV e como apagá-lo (null = não deu). */
  sintetizar_neutra: (voz_id: string, idioma: 'pt' | 'en', frase: string, signal?: AbortSignal) =>
    Promise<{ wav: string; limpar?: () => void } | null>
}

interface LinhaVoz { id: string; nome: string; genero: string | null; idioma: string | null }

/** Vozes `voxcpm/<id>` em uso na série (narrador e personagens), sem repetir. */
function ids_em_uso(banco: DatabaseSync, projeto_id: string): string[] {
  const linhas = banco.prepare(
    `SELECT voz_narrador AS voz FROM projetos WHERE id = ?
     UNION SELECT voz FROM personagens WHERE projeto_id = ? AND tipo = 'personagem'`,
  ).all(projeto_id, projeto_id) as { voz: string | null }[]
  const ids = linhas.map((l) => l.voz ?? '').filter((v) => v.startsWith(PREFIXO_VOXCPM)).map((v) => v.slice(PREFIXO_VOXCPM.length))
  return [...new Set(ids)]
}

export function criar_referencias_timbre(deps: DepsReferenciasTimbre) {
  async function medidas_da_voz(voz: LinhaVoz, padrao: MedidasPadrao, idioma: 'pt' | 'en', signal?: AbortSignal): Promise<MedidasVoz | null> {
    const gravadas = ler_medidas_voz(deps.banco, voz.id)
    if (gravadas) return gravadas
    const do_pacote = padrao.vozes[voz.id]
    if (do_pacote) return do_pacote
    let sintese: Awaited<ReturnType<DepsReferenciasTimbre['sintetizar_neutra']>> = null
    try {
      sintese = await deps.sintetizar_neutra(voz.id, idioma, FRASE_NEUTRA[idioma], signal)
      if (!sintese) return null
      const r = await deps.medidor.medir(sintese.wav, signal)
      if (r.estado !== 'ok') return null
      gravar_medidas_voz(deps.banco, voz.id, r.medidas)
      return r.medidas
    } catch {
      return null
    } finally {
      try { sintese?.limpar?.() } catch { /* limpeza best-effort */ }
    }
  }

  return async function referencias(pedido: PedidoChecagem, signal?: AbortSignal): Promise<ReferenciasTimbre | null> {
    const padrao = carregar_medidas_padrao(deps.arquivo_medidas_padrao)
    if (!padrao) return null
    const genero = pedido.genero ?? null
    const idioma_pedido = pedido.idioma === 'pt' || pedido.idioma === 'en' ? pedido.idioma : null
    if (!genero || !pedido.projeto_id) return { vozes: [], estatistica: { media: [], desvio: [] } }
    const estatistica = estatistica_referencia(padrao, idioma_pedido, genero)
    if (!estatistica) return null
    const vozes: VozDeReferencia[] = []
    for (const id of ids_em_uso(deps.banco, pedido.projeto_id)) {
      const voz = deps.banco.prepare('SELECT id, nome, genero, idioma FROM vozes_locais WHERE id = ?').get(id) as LinhaVoz | undefined
      if (!voz || voz.genero !== genero) continue
      const m = await medidas_da_voz(voz, padrao, idioma_pedido ?? 'pt', signal)
      if (m) vozes.push({ nome: voz.nome, mfcc: m.mfcc })
    }
    return { vozes, estatistica }
  }
}
