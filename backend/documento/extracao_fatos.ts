// resumo-fiel-documento · 2.2 · Extração de fatos por lote de páginas (funções puras).
// No modo "resumo fiel" o job lê o recorte do documento em lotes de páginas e pede ao Ollama a lista
// de FATOS relevantes de cada lote, com a página de origem e a importância; o resumo acumulado e os
// personagens novos seguem as mesmas regras da leitura em lotes do modo antigo (enredo.ts).
import type { Projeto } from '../projetos/projetos'
import { REGRA_ELENCO_LOTE, RESUMO_ACUMULADO_MAXIMO } from '../roteiro/enredo'
import { esquema_lote_documento, type LoteDocumentoOllama } from '../roteiro/esquema_enredo'

export const IMPORTANCIAS = ['essencial', 'relevante', 'detalhe'] as const
export type Importancia = (typeof IMPORTANCIAS)[number]

export interface FatoExtraido {
  texto: string
  pagina: number
  importancia: Importancia
  personagens: string[]
}

export interface LoteFatos {
  resumo: string
  personagens: LoteDocumentoOllama['personagens']
  fatos: FatoExtraido[]
}

export interface PaginaFatos {
  pagina: number
  paragrafos: string[]
}

// Reaproveita a validação de personagens do lote do documento.
const esquema_personagens = esquema_lote_documento.shape.personagens

export function montar_prompt_fatos(
  projeto: Pick<Projeto, 'titulo' | 'descricao'>,
  elenco: Array<{ nome: string; descricao_visual: string }>,
  resumo_acumulado: string,
  paginas: PaginaFatos[],
  instrucao?: string,
): string {
  const cast = elenco.length > 0
    ? elenco.map((p) => (p.descricao_visual.trim() !== '' ? `${p.nome} — ${p.descricao_visual}` : p.nome)).join('; ')
    : '(nenhum personagem conhecido)'
  const numeros = paginas.map((p) => p.pagina)
  const lista = numeros.join(', ')
  const linhas = [
    'Você é um roteirista que vai contar esta história com fidelidade, em resumo. ' +
      'Você lê o documento aos poucos, um lote de páginas por vez, e anota os fatos de cada lote.',
    '',
    `Projeto: "${projeto.titulo}"`,
    `Personagens conhecidos: ${cast}`,
  ]
  const extra = (projeto.descricao ?? '').trim()
  if (extra !== '') linhas.push(`Instrução extra do usuário: ${extra}`)
  linhas.push(
    '',
    'Resumo da história até aqui:',
    resumo_acumulado.trim() !== '' ? resumo_acumulado : '(vazio: este é o primeiro lote)',
    '',
    `Trechos deste lote, na ordem do texto (páginas ${lista}). Cada parágrafo começa com a página de onde veio, como [p. N]:`,
    '',
  )
  for (const p of paginas) {
    for (const paragrafo of p.paragrafos) linhas.push(`[p. ${p.pagina}] ${paragrafo}`)
  }
  linhas.push(
    '',
    '=== FIM DOS TRECHOS ===',
    '',
    'Extraia os FATOS relevantes destes trechos, na ordem do texto. ' +
      'Cada fato é UMA frase curta, com as palavras do próprio texto quando possível, ' +
      'sem inventar nomes, números, datas nem acontecimentos que não estão nos trechos.',
    `"pagina" é a página marcada no parágrafo de onde o fato saiu; use só as páginas deste lote (${lista}).`,
    '"importancia" é "essencial" (sem ele a história não se entende), "relevante" (enriquece a história) ' +
      'ou "detalhe" (pode cair num resumo curto).',
    '"personagens" de cada fato lista os nomes que aparecem nele (lista vazia se nenhum).',
    `Devolva também o resumo da história até o fim deste lote, juntando o resumo anterior e os trechos novos, com até ${RESUMO_ACUMULADO_MAXIMO} caracteres.`,
    '',
    'Responda SOMENTE com JSON válido (sem markdown, sem comentários), neste formato:',
    '{"ok": true, "resumo": "Resumo da história até aqui.", ' +
      '"personagens": [{"nome": "Ana", "descricao_visual": "Mulher de uns 30 anos, pele clara, cabelo castanho longo, vestido verde", "descricao_visual_en": "Woman around 30, fair skin, long brown hair, green dress", "genero": "feminino", "faixa_etaria": "adulto"}], ' +
      `"fatos": [{"texto": "Ana chega à ilha de barco.", "pagina": ${numeros[0] ?? 1}, "importancia": "essencial", "personagens": ["Ana"]}]}`,
    '',
    `Regras: "resumo" com pelo menos 1 caractere; "fatos" com pelo menos 1 item, cada um com "texto" (≥ 1 caractere), ` +
      `"pagina" (uma de ${lista}), "importancia" ("essencial", "relevante" ou "detalhe") e "personagens" (lista de nomes); ` +
      REGRA_ELENCO_LOTE,
  )
  const ajuste = instrucao?.trim() ?? ''
  if (ajuste !== '') linhas.push(`Ajuste pedido pelo usuário: ${ajuste}`)
  return linhas.join('\n')
}

function texto_ou_vazio(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : ''
}

export function validar_lote_fatos(json: unknown, paginas: number[]): { valor: LoteFatos } | { erros: string[] } {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { erros: ['a resposta deve ser um objeto JSON'] }
  }
  const obj = json as Record<string, unknown>
  const erros: string[] = []
  if (obj.ok !== true) erros.push('"ok" deve ser true')
  const resumo = texto_ou_vazio(obj.resumo)
  if (resumo === '') erros.push('"resumo" vazio')

  const r_personagens = esquema_personagens.safeParse(obj.personagens)
  if (!r_personagens.success) {
    for (const i of r_personagens.error.issues) erros.push(`campo "personagens.${i.path.join('.')}" inválido`)
  }

  const fatos: FatoExtraido[] = []
  const lista = paginas.join(', ')
  if (!Array.isArray(obj.fatos) || obj.fatos.length === 0) {
    erros.push('"fatos" ausente ou vazio')
  } else {
    obj.fatos.forEach((bruto, i) => {
      const rotulo = `fato ${i + 1}`
      if (typeof bruto !== 'object' || bruto === null) {
        erros.push(`${rotulo}: deve ser um objeto`)
        return
      }
      const f = bruto as Record<string, unknown>
      const texto = texto_ou_vazio(f.texto)
      if (texto === '') erros.push(`${rotulo}: "texto" vazio`)
      const importancia = f.importancia
      if (!IMPORTANCIAS.includes(importancia as Importancia)) {
        erros.push(`${rotulo}: "importancia" ${JSON.stringify(importancia)} inválida (use essencial, relevante ou detalhe)`)
      }
      const pagina = f.pagina
      if (typeof pagina !== 'number' || !paginas.includes(pagina)) {
        erros.push(`${rotulo}: página ${String(pagina)} fora do lote (páginas ${lista})`)
      }
      let nomes: string[] = []
      if (f.personagens !== undefined && f.personagens !== null) {
        if (!Array.isArray(f.personagens) || f.personagens.some((n) => typeof n !== 'string')) {
          erros.push(`${rotulo}: "personagens" deve ser uma lista de nomes`)
        } else {
          nomes = (f.personagens as string[]).map((n) => n.trim()).filter((n) => n !== '')
        }
      }
      fatos.push({ texto, pagina: pagina as number, importancia: importancia as Importancia, personagens: nomes })
    })
  }

  if (erros.length > 0 || !r_personagens.success) return { erros }
  return { valor: { resumo, personagens: r_personagens.data, fatos } }
}

// Mesmo texto da nova tentativa da leitura em lotes (enredo.ts).
export function prompt_nova_tentativa_fatos(prompt: string, erros: string[]): string {
  return `${prompt}\n\nA resposta anterior foi recusada por: ${erros.join('; ')}. ` +
    'Corrija e devolva o JSON completo.'
}
