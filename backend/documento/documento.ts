// episodios-e-documento · 3.1 · D5 e D6 · Extração do texto do documento e divisão em partes.
import { ErroOperacional } from '../nucleo/erros'

export const LIMITE_DOCUMENTO = 6_000_000
export const LIMITE_RECORTE = 1_000_000
// 10 car/s: a fala da voz anda a ~15 car/s; a folga cobre cenas sem fala e o arredondamento das durações.
const CARACTERES_POR_MINUTO = 60 * 10

// CRLF/CR → LF, espaços e tabs repetidos → 1 espaço, 3+ quebras → 2.
export function normalizar(texto: string): string {
  return texto
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export interface PaginaDocumento {
  numero: number
  rotulo: string | null
  texto: string
}

const ERRO_PDF = () =>
  new ErroOperacional('Não foi possível ler o PDF.', 'Confira se o arquivo não está corrompido ou protegido por senha.')

async function paginas_do_pdf(bytes: Uint8Array): Promise<PaginaDocumento[]> {
  try {
    const { extractText, getDocumentProxy } = await import('unpdf')
    const pdf = await getDocumentProxy(new Uint8Array(bytes))
    const { text } = await extractText(pdf, { mergePages: false })
    let rotulos: string[] | null = null
    try {
      rotulos = (await pdf.getPageLabels()) ?? null
    } catch {
      rotulos = null
    }
    // Rótulos iguais à posição (1, 2, 3...) não dizem nada: tratados como ausentes.
    if (rotulos && rotulos.every((r, i) => r === String(i + 1))) rotulos = null
    return text.map((t, i) => ({ numero: i + 1, rotulo: rotulos?.[i] ?? null, texto: normalizar(t) }))
  } catch {
    throw ERRO_PDF()
  }
}

export async function extrair_paginas(nome: string, bytes: Uint8Array): Promise<PaginaDocumento[]> {
  const ext = nome.includes('.') ? (nome.split('.').pop() ?? '').toLowerCase() : ''
  let paginas: PaginaDocumento[]
  if (ext === 'txt' || ext === 'md') {
    paginas = [{ numero: 1, rotulo: null, texto: normalizar(new TextDecoder('utf-8').decode(bytes)) }]
  } else if (ext === 'pdf') {
    paginas = await paginas_do_pdf(bytes)
    if (paginas.every((p) => p.texto === '')) {
      throw new ErroOperacional('PDF sem texto selecionável.', 'Use um PDF com texto (não escaneado) ou envie um .txt ou .md.')
    }
  } else {
    throw new ErroOperacional(
      `Formato não suportado${ext ? ` (.${ext})` : ''}.`,
      'Envie um arquivo .txt, .md ou .pdf.',
    )
  }
  const total = paginas.reduce((n, p) => n + p.texto.length, 0)
  if (total > LIMITE_DOCUMENTO) {
    throw new ErroOperacional(
      `O documento tem ${total} caracteres e o limite é ${LIMITE_DOCUMENTO}.`,
      'Divida o documento em partes menores e crie um projeto para cada uma.',
    )
  }
  return paginas
}

// Posições (a partir de 1) do intervalo pedido por rótulo (PDF com rótulos) ou por posição.
export function resolver_intervalo(
  paginas: PaginaDocumento[],
  inicio?: string,
  fim?: string,
): { inicio: number; fim: number } {
  const total = paginas.length
  if (inicio === undefined && fim === undefined) return { inicio: 1, fim: total }
  const com_rotulos = paginas.some((p) => p.rotulo !== null)
  const numeracao = com_rotulos ? 'numeração do PDF' : 'posição no arquivo'
  const erro = (motivo: string) =>
    new ErroOperacional(
      `${motivo} O documento tem ${total} ${total === 1 ? 'página' : 'páginas'} (${numeracao}).`,
      `Informe páginas existentes, com o início antes do fim, na ${numeracao}.`,
    )
  const achar = (ref: string, a_partir: number): number => {
    if (com_rotulos) return paginas.findIndex((p, i) => i + 1 >= a_partir && p.rotulo === ref.trim()) + 1
    const n = /^\d+$/.test(ref.trim()) ? Number(ref) : 0
    return n >= a_partir && n <= total ? n : 0
  }
  const i = achar(inicio ?? paginas[0].rotulo ?? '1', 1)
  if (i === 0) return fail(erro(`A página inicial "${inicio}" não existe.`))
  const f = achar(fim ?? paginas[total - 1].rotulo ?? String(total), i)
  if (f === 0) return fail(erro(`A página final "${fim}" não existe a partir da página inicial.`))
  return { inicio: i, fim: f }
}

function fail(e: ErroOperacional): never {
  throw e
}

// Junta os textos do intervalo; acima do limite pede um intervalo menor.
export function recortar(
  paginas: PaginaDocumento[],
  intervalo: { inicio: number; fim: number },
  limite = LIMITE_RECORTE,
): string {
  const texto = paginas
    .slice(intervalo.inicio - 1, intervalo.fim)
    .map((p) => p.texto)
    .join('\n\n')
  if (texto.length > limite) {
    throw new ErroOperacional(
      `O recorte tem ${texto.length} caracteres e o limite é ${limite} (documento com ${paginas.length} páginas).`,
      'Escolha um intervalo de páginas menor.',
    )
  }
  return texto
}

// Junta parágrafos (`\n\n`) até `limite` caracteres; parágrafo maior que o limite fica sozinho.
function agrupar_paragrafos(texto: string, limite: number): string[] {
  const grupos: string[] = []
  let atual = ''
  for (const par of texto.split('\n\n').filter((p) => p.trim() !== '')) {
    if (atual === '') atual = par
    else if (atual.length + 2 + par.length <= limite) atual += `\n\n${par}`
    else {
      grupos.push(atual)
      atual = par
    }
  }
  if (atual !== '') grupos.push(atual)
  return grupos
}

export interface ParteDocumento {
  texto: string
  pagina_inicio: number
  pagina_fim: number
}

// Corta só entre parágrafos, com `alvo_min × 600` caracteres por parte. 4.9 · D9: uma última parte
// menor que `(alvo − 1) × 600` é juntada à anterior quando a soma cabe em `(alvo + 1) × 600`.
// documento-por-paginas · D6: cada parágrafo leva o número da sua página e a parte guarda as páginas
// do primeiro e do último.
export function dividir_paginas_em_partes(paginas: PaginaDocumento[], alvo_min: number): ParteDocumento[] {
  const limite = alvo_min * CARACTERES_POR_MINUTO
  const partes: ParteDocumento[] = []
  let atual: ParteDocumento | null = null
  for (const pagina of paginas) {
    for (const par of pagina.texto.split('\n\n').filter((p) => p.trim() !== '')) {
      if (atual === null) atual = { texto: par, pagina_inicio: pagina.numero, pagina_fim: pagina.numero }
      else if (atual.texto.length + 2 + par.length <= limite) {
        atual.texto += `\n\n${par}`
        atual.pagina_fim = pagina.numero
      } else {
        partes.push(atual)
        atual = { texto: par, pagina_inicio: pagina.numero, pagina_fim: pagina.numero }
      }
    }
  }
  if (atual !== null) partes.push(atual)
  if (partes.length >= 2) {
    const penultima = partes[partes.length - 2]
    const ultima = partes[partes.length - 1]
    const juntas = `${penultima.texto}\n\n${ultima.texto}`
    if (ultima.texto.length < (alvo_min - 1) * CARACTERES_POR_MINUTO && juntas.length <= (alvo_min + 1) * CARACTERES_POR_MINUTO) {
      partes.splice(-2, 2, { texto: juntas, pagina_inicio: penultima.pagina_inicio, pagina_fim: ultima.pagina_fim })
    }
  }
  return partes
}

export function dividir_em_partes(texto: string, alvo_min: number): string[] {
  return dividir_paginas_em_partes([{ numero: 1, rotulo: null, texto }], alvo_min).map((p) => p.texto)
}

// 4.9 · D9: blocos de cerca de 1,5 min (900 caracteres) do trecho de um episódio, um job por bloco.
export const CARACTERES_POR_BLOCO = 900

export function dividir_em_blocos(trecho: string, max = CARACTERES_POR_BLOCO): string[] {
  // Um parágrafo maior que o bloco (página de PDF sem linha em branco) é cortado entre frases e,
  // se uma frase sozinha passar do limite, entre palavras; o texto nunca é perdido.
  return agrupar_paragrafos(trecho, max).flatMap((grupo) => (grupo.length <= max ? [grupo] : cortar_longo(grupo, max)))
}

function agrupar_pedacos(pedacos: string[], max: number): string[] {
  const grupos: string[] = []
  let atual = ''
  for (const p of pedacos) {
    if (atual === '') atual = p
    else if (atual.length + 1 + p.length <= max) atual += ` ${p}`
    else {
      grupos.push(atual)
      atual = p
    }
  }
  if (atual !== '') grupos.push(atual)
  return grupos
}

function cortar_longo(texto: string, max: number): string[] {
  const frases = texto.split(/(?<=[.!?…])\s+/).filter((f) => f.trim() !== '')
  const pedacos = frases.flatMap((f) => (f.length <= max ? [f] : agrupar_pedacos(f.split(/\s+/), max)))
  return agrupar_pedacos(pedacos, max)
}
