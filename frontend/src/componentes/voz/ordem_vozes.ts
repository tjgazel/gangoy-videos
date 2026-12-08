// vozes-femininas · D6 · Lista do seletor de voz: filtra pelo gênero do personagem e põe as vozes
// em português primeiro, mantendo a ordem original em cada grupo.
// voz-provedores · 2.2 (D2/D7): ids qualificados (`kokoro/...`, `eleven/...`); id sem barra é Kokoro legado.
// Provedor, idioma e origem vêm do catálogo quando presentes; senão, do id nativo do Kokoro.
import type { FaixaEtaria, OrigemVoz, ProvedorVoz, Voz, VozCatalogo } from '../../api'

export type GeneroSeletor = 'feminino' | 'masculino' | null | undefined
export type { ProvedorVoz }

// Voz aceita pelo seletor: a `Voz` antiga com os metadados opcionais do catálogo.
export type VozSeletor = Voz & Partial<Pick<VozCatalogo, 'provedor' | 'idioma' | 'origem'>>

// A mistura usa ':' para peso, por isso o provedor nunca é separado por ':'.
// vozes-gratis · 4.1 (D6): `voxcpm/` é VoxCPM2; o resto (com `kokoro/` ou sem barra) é Kokoro.
export function separar_provedor_voz(id: string): ProvedorVoz {
  if (id.startsWith('eleven/')) return 'eleven'
  if (id.startsWith('voxcpm/')) return 'voxcpm'
  return 'kokoro'
}

// `pf_dora` e `kokoro/pf_dora` são a mesma voz.
export function normalizar_id_voz(id: string): string {
  return id.includes('/') ? id : `kokoro/${id}`
}

export function mesma_voz(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && normalizar_id_voz(a) === normalizar_id_voz(b)
}

function id_nativo_kokoro(id: string): string {
  return id.startsWith('kokoro/') ? id.slice('kokoro/'.length) : id
}

const provedor_de = (v: VozSeletor): ProvedorVoz => v.provedor ?? separar_provedor_voz(v.id)

// Kokoro: 1ª letra do id nativo é o idioma.
const IDIOMA_KOKORO: Record<string, string> = {
  p: 'pt-BR', a: 'en-US', b: 'en-GB', e: 'es', f: 'fr', h: 'hi', i: 'it', j: 'ja', z: 'zh',
}

export function idioma_da_voz(v: VozSeletor): string | null {
  if (v.idioma !== undefined) return v.idioma
  if (provedor_de(v) !== 'kokoro') return null
  return IDIOMA_KOKORO[id_nativo_kokoro(v.id).charAt(0)] ?? null
}

const NOME_IDIOMA: Record<string, string> = {
  'en-us': 'Inglês EUA', 'en-gb': 'Inglês UK', en: 'Inglês', es: 'Espanhol', fr: 'Francês',
  hi: 'Hindi', it: 'Italiano', ja: 'Japonês', zh: 'Chinês',
}

const eh_portugues = (idioma: string | null): boolean => !!idioma && idioma.toLowerCase().startsWith('pt')

export function etiqueta_idioma(v: VozSeletor): string {
  const idioma = idioma_da_voz(v)
  if (!idioma) return 'Outro idioma'
  if (eh_portugues(idioma)) return 'Português'
  const chave = idioma.toLowerCase()
  return NOME_IDIOMA[chave] ?? NOME_IDIOMA[chave.split('-')[0]] ?? 'Outro idioma'
}

const TEXTO_ORIGEM: Record<OrigemVoz, string> = {
  original: 'Original', mistura: 'Mistura', ajuste: 'Ajuste', clonada: 'Clonada', biblioteca: 'Biblioteca', design: 'Design',
}

// D7: origem do catálogo; sem ela, do id do Kokoro (mistura = `+` seguido de letra; ajuste = sufixo `@`).
export function origem_da_voz(v: VozSeletor): { texto: string; tipo: OrigemVoz } {
  let tipo: OrigemVoz = v.origem ?? 'original'
  if (!v.origem && provedor_de(v) === 'kokoro') {
    const nativo = id_nativo_kokoro(v.id)
    const base = nativo.split('@')[0]
    if (/\+(?![0-9])/.test(base)) tipo = 'mistura'
    else if (nativo.includes('@')) tipo = 'ajuste'
  }
  return { texto: TEXTO_ORIGEM[tipo], tipo }
}

export const ROTULO_PROVEDOR: Record<ProvedorVoz, string> = { kokoro: 'Local', voxcpm: 'Local (VoxCPM2)', eleven: 'ElevenLabs' }
export const rotulo_provedor = (v: VozSeletor): string => ROTULO_PROVEDOR[provedor_de(v)]

// Português primeiro (locais, Kokoro e VoxCPM2, antes de ElevenLabs), depois os outros idiomas e,
// no fim, idioma desconhecido; a ordem original vale dentro de cada grupo (o sort é estável).
function ordenar<T extends VozSeletor>(l: T[]): T[] {
  const peso = (v: T): number => {
    const idioma = idioma_da_voz(v)
    const grupo = eh_portugues(idioma) ? 0 : idioma ? 1 : 2
    return grupo * 2 + (provedor_de(v) === 'eleven' ? 1 : 0)
  }
  return [...l].sort((a, b) => peso(a) - peso(b))
}

// `faixa` undefined = sem agrupar por faixa; null = adulto (D5/D6).
export function vozes_do_seletor<T extends VozSeletor>(
  vozes: T[],
  genero: GeneroSeletor,
  selecionada: string | null | undefined,
  faixa?: FaixaEtaria | null,
): T[] {
  const do_genero = genero ? vozes.filter((v) => v.genero === genero) : vozes
  // A voz já selecionada fica mesmo sendo de outro gênero (no fim), para o campo não ficar vazio.
  const extra = genero ? vozes.filter((v) => v.genero !== genero && mesma_voz(v.id, selecionada)) : []
  if (faixa === undefined) return [...ordenar(do_genero), ...extra]
  const alvo = faixa ?? 'adulto'
  const do_grupo = (v: T): boolean => (v.faixa_etaria ?? 'adulto') === alvo
  return [...ordenar(do_genero.filter(do_grupo)), ...ordenar(do_genero.filter((v) => !do_grupo(v))), ...extra]
}

// D7: a troca muda o provedor quando nenhuma voz de referência (a do áudio) é do provedor escolhido.
export function muda_provedor(nova: string, referencias: string[]): boolean {
  const prov = separar_provedor_voz(nova)
  return referencias.length > 0 && !referencias.some((r) => separar_provedor_voz(r) === prov)
}
