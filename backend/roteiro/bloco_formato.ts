// formatos · 3.1 (D6/D7) · Bloco "Formato da série" dos prompts do roteiro (função pura).
// Traz da cópia do formato na série: tipo de fala, forma (gancho/promessa/fechamento conforme o bloco),
// tom, corpo (só sem documento ou em inspiração) e lições, com teto de 800 caracteres; depois, em
// linhas próprias, o idioma e o público do canal.
import type { FormatoDaSerie } from '../../compartilhado/contratos/formato'
import type { IdiomaCanal } from '../../compartilhado/contratos/canal'

export const TETO_BLOCO_FORMATO = 800
const MAX_LICOES = 5

export interface CanalDoFormato {
  idioma: IdiomaCanal
  publico: string
  feito_para_criancas: boolean
}

export interface ContextoFormato {
  /** `plano` leva a forma inteira; `bloco` leva gancho e promessa só no primeiro, fechamento só no último. */
  fase: 'plano' | 'bloco'
  primeiro?: boolean
  ultimo?: boolean
  com_documento: boolean
  modo_documento: 'integral' | 'resumo' | 'inspiracao' | null
  /** Canal da série; sem canal valem português e nenhuma linha de público. */
  canal: CanalDoFormato | null
}

/** O que o prompt recebe para montar o bloco (a posição do bloco ele mesmo calcula). */
export interface EntradaFormato {
  formato: FormatoDaSerie
  canal: CanalDoFormato | null
  com_documento: boolean
  modo_documento: ContextoFormato['modo_documento']
}

export const REGRAS_CRIANCAS = 'Feito para crianças: sem violência gráfica, sem medo intenso e com linguagem simples.'

/** Corpo do formato só vale sem documento ou com documento em inspiração. */
function usa_corpo(c: ContextoFormato): boolean {
  return !c.com_documento || c.modo_documento === 'inspiracao'
}

/** Trecho "Formato da série" (até 800 caracteres): falas, forma, tom, corpo e lições. */
export function trecho_formato(formato: FormatoDaSerie, c: ContextoFormato): string {
  const { forma, corpo, falas, tom, licoes } = formato.dados
  const linhas = ['Formato da série:']
  linhas.push(
    falas === 'so_narrador'
      ? 'Falas: só o narrador; toda fala com "falante" "narrador".'
      : 'Falas: diálogo entre os personagens, com o narrador quando preciso.',
  )
  const plano = c.fase === 'plano'
  if (plano || c.primeiro) {
    linhas.push(`Gancho (abertura do vídeo): ${forma.gancho}`)
    linhas.push(`Promessa do vídeo: apresentada até ${forma.promessa_s} s.`)
  }
  if (plano || c.ultimo) linhas.push(`Fechamento: ${forma.fechamento}`)
  if (plano) linhas.push(`Ritmo: ${forma.ppm} palavras por minuto; episódios de cerca de ${forma.duracao_min} min.`)
  if (tom.trim() !== '') linhas.push(`Tom: ${tom}`)
  if (usa_corpo(c)) {
    const orientacao = corpo.orientacao.trim()
    linhas.push(`Corpo (${corpo.tipo})${orientacao !== '' ? `: ${orientacao}` : ''}`)
  }
  const licoes_usadas = licoes.slice(0, MAX_LICOES).filter((l) => l.trim() !== '')
  if (licoes_usadas.length > 0) linhas.push(`Lições: ${licoes_usadas.join(' | ')}`)

  // Teto: acumula as linhas na ordem; a que estourar é cortada e as seguintes caem.
  let texto = ''
  for (const linha of linhas) {
    const novo = texto === '' ? linha : `${texto}\n${linha}`
    if (novo.length <= TETO_BLOCO_FORMATO) {
      texto = novo
      continue
    }
    const sobra = TETO_BLOCO_FORMATO - texto.length - 2
    if (sobra > 10) texto = `${texto}\n${linha.slice(0, sobra).trimEnd()}…`
    break
  }
  return texto
}

/** Linhas do canal: idioma do roteiro, público e regras de "feito para crianças". */
export function linhas_canal(canal: CanalDoFormato | null): string[] {
  const idioma = canal?.idioma === 'en' ? 'inglês' : 'português do Brasil'
  const linhas = [
    `Idioma do vídeo: escreva "texto_fala", "descricao" e os títulos em ${idioma}; ` +
      '"prompt_visual" em inglês e os campos "*_pt" em português.',
  ]
  const publico = canal?.publico.trim() ?? ''
  if (publico !== '') linhas.push(`Público: ${publico}`)
  if (canal?.feito_para_criancas) linhas.push(REGRAS_CRIANCAS)
  return linhas
}

/**
 * Última linha dos prompts de canal `en`: o enredo, os resumos e os momentos vêm em pt-BR, e a linha de
 * idioma no meio do prompt não basta para o modelo escrever em inglês. Em `pt` não acrescenta nada.
 */
export function lembrete_idioma(entrada: EntradaFormato | undefined): string[] {
  if (entrada?.canal?.idioma !== 'en') return []
  return ['', 'Lembrete final de idioma: os valores de "texto_fala", "descricao" e dos títulos vão em inglês, ' +
    'mesmo com o enredo, os resumos e os momentos acima em português. As chaves do JSON e os demais campos ' +
    'seguem exatamente como pedido acima (chaves em português, como "nome" e "descricao_visual").']
}

/** Bloco completo para o prompt: trecho do formato, linha em branco e linhas do canal. */
export function bloco_formato(formato: FormatoDaSerie, contexto: ContextoFormato): string {
  return `${trecho_formato(formato, contexto)}\n\n${linhas_canal(contexto.canal).join('\n')}`
}

/** Posição do prompt: o plano (forma inteira) ou um bloco do episódio (primeiro/último). */
export type PosicaoFormato = { fase: 'plano' } | { fase: 'bloco'; primeiro: boolean; ultimo: boolean }

/** Monta o bloco a partir da entrada do prompt e da posição dele. */
export function bloco_da_entrada(entrada: EntradaFormato, posicao: PosicaoFormato): string {
  return bloco_formato(entrada.formato, {
    ...posicao,
    com_documento: entrada.com_documento,
    modo_documento: entrada.modo_documento,
    canal: entrada.canal,
  })
}
