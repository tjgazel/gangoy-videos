// pacote-publicacao · 2.2 (D3) · Prompt do job `gerar_pacote` (função pura): o episódio, a série, o formato, o canal e os
// exemplos das referências. Spec pacote-episodio: "Conteúdo gerado do pacote" e "Exemplos das referências estudadas".
import type { FormatoDaSerie } from '../../compartilhado/contratos/formato'
import type { ExemplosPacote } from '../../compartilhado/contratos/pacote'
import { REGRAS_CRIANCAS, type CanalDoFormato } from '../roteiro/bloco_formato'

export const TETO_ENREDO_PACOTE = 1500

export interface EntradaPromptPacote {
  serie: { titulo: string; enredo: string | null }
  episodio: { numero: number; titulo: string; resumo: string; momentos: string[] }
  /** Títulos dos episódios anteriores (para o título novo não repetir o que já foi usado). */
  anteriores: string[]
  formato: FormatoDaSerie
  canal: CanalDoFormato | null
  exemplos: ExemplosPacote
  /** Ajuste pedido pelo usuário ao gerar de novo. */
  instrucao?: string
}

const FORMATO_PEDIDO = `{
  "titulos": ["5 títulos diferentes entre si, de 10 a 70 caracteres cada"],
  "promessa": "o que o espectador vai ver ou descobrir, até 200 caracteres",
  "capa": {
    "conceito": "ideia da capa em português, até 300 caracteres",
    "texto": "texto curto da capa, até 28 caracteres",
    "prompt": "prompt da imagem de fundo da capa em inglês, até 600 caracteres, sem texto, letras nem logotipos na imagem"
  }
}`

function bloco_exemplos(ex: ExemplosPacote): string[] {
  if (ex.titulos.length === 0 && ex.ganchos.length === 0) return []
  const linhas = ['Exemplos de estilo de vídeos de referência (inspire-se no estilo; não copie os títulos nem os ganchos):']
  if (ex.titulos.length > 0) linhas.push(`Títulos: ${ex.titulos.map((t) => `"${t}"`).join(' | ')}`)
  if (ex.ganchos.length > 0) linhas.push(`Ganchos: ${ex.ganchos.map((g) => `"${g}"`).join(' | ')}`)
  return [...linhas, '']
}

export function montar_prompt_pacote(e: EntradaPromptPacote): string {
  const { forma, tom } = e.formato.dados
  const en = e.canal?.idioma === 'en'
  const linhas: string[] = [
    'Você prepara o pacote de publicação de um episódio de uma série de vídeos do YouTube: títulos, promessa e capa.',
    '',
    `Série: ${e.serie.titulo}`,
  ]
  const enredo = e.serie.enredo?.trim() ?? ''
  if (enredo !== '') linhas.push(`Enredo da série: ${enredo.slice(0, TETO_ENREDO_PACOTE)}`)
  linhas.push('', `Episódio ${e.episodio.numero}: ${e.episodio.titulo}`, `Resumo: ${e.episodio.resumo}`)
  const momentos = e.episodio.momentos.map((m) => m.trim()).filter((m) => m !== '')
  if (momentos.length > 0) linhas.push('Momentos do episódio:', ...momentos.map((m, i) => `${i + 1}. ${m}`))
  if (e.anteriores.length > 0) linhas.push('', `Títulos dos episódios anteriores (não repita): ${e.anteriores.join(' | ')}`)
  linhas.push('', 'Formato da série:', `Gancho (abertura do vídeo): ${forma.gancho}`, `A promessa do vídeo é apresentada até ${forma.promessa_s} s.`)
  if (tom.trim() !== '') linhas.push(`Tom: ${tom}`)
  const publico = e.canal?.publico.trim() ?? ''
  if (publico !== '') linhas.push(`Público: ${publico}`)
  if (e.canal?.feito_para_criancas) linhas.push(REGRAS_CRIANCAS)
  linhas.push('', ...bloco_exemplos(e.exemplos))
  const instrucao = e.instrucao?.trim() ?? ''
  if (instrucao !== '') linhas.push(`Ajuste pedido pelo usuário:\n${instrucao}`, '')
  linhas.push(
    en
      ? 'Idioma do canal: inglês. Escreva os títulos e o texto da capa em inglês; o conceito da capa segue em português e o prompt da imagem em inglês.'
      : 'Idioma do canal: português do Brasil. Escreva os títulos, a promessa e o texto da capa em português do Brasil.',
    'Os títulos devem despertar curiosidade sem enganar: o episódio precisa cumprir o que o título promete.',
    'Dê exatamente 5 títulos diferentes entre si (de 10 a 70 caracteres).',
    '',
    'Responda SOMENTE com um objeto JSON neste formato:',
    FORMATO_PEDIDO,
  )
  return linhas.join('\n')
}
