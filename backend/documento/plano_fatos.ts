// resumo-fiel-documento · 3.2 · D6 · Fase 1 no modo resumo: título e resumo de cada episódio a partir
// só dos fatos marcados, numa chamada (em lotes acima de 12.000 caracteres), com o enredo e os
// personagens novos. Recusa na validação leva a UMA nova tentativa com os erros no prompt.
import type { Projeto } from '../projetos/projetos'
import type { Personagem } from '../personagens/personagens'
import { esquema_lote_documento, type LoteDocumentoOllama } from '../roteiro/esquema_enredo'
import { ErroOperacional } from '../nucleo/erros'
import {
  REGRA_ELENCO_LOTE, RESUMO_ACUMULADO_MAXIMO, CARACTERES_POR_LOTE, chamar_ollama_json, pedido_das_fases, chave_nome,
  type DepsEnredo, type EpisodioPlano, type FuncaoChatOllama,
} from '../roteiro/enredo'
import { prompt_nova_tentativa_fatos } from './extracao_fatos'

export interface EpisodioDeFatos {
  numero: number
  fatos: string[]
}

export interface PlanoFatos {
  enredo: string
  personagens: LoteDocumentoOllama['personagens']
  episodios: EpisodioPlano[]
}

const esquema_personagens = esquema_lote_documento.shape.personagens

export function montar_prompt_plano_fatos(
  projeto: Pick<Projeto, 'titulo' | 'descricao'>,
  elenco: Array<{ nome: string; descricao_visual: string }>,
  episodios: EpisodioDeFatos[],
  instrucao?: string,
  resumo_anterior: string = '',
): string {
  const cast = elenco.length > 0
    ? elenco.map((p) => (p.descricao_visual.trim() !== '' ? `${p.nome} — ${p.descricao_visual}` : p.nome)).join('; ')
    : '(nenhum personagem conhecido)'
  const numeros = episodios.map((e) => e.numero)
  const lista = numeros.join(', ')
  const linhas = [
    'Você é um roteirista que conta esta história com fidelidade, em resumo. Os fatos abaixo foram tirados do documento ' +
      'e já estão divididos em episódios; você dá o título e o resumo de cada episódio.',
    '',
    `Projeto: "${projeto.titulo}"`,
    `Personagens conhecidos: ${cast}`,
  ]
  const extra = (projeto.descricao ?? '').trim()
  if (extra !== '') linhas.push(`Instrução extra do usuário: ${extra}`)
  linhas.push(
    '',
    'Resumo da história até aqui:',
    resumo_anterior.trim() !== '' ? resumo_anterior : '(vazio: estes são os primeiros episódios)',
    '',
    `Fatos de cada episódio, na ordem da história (episódios ${lista}). Cada fato começa com a página de onde veio, como [p. N]:`,
  )
  for (const e of episodios) {
    linhas.push('', `=== EPISÓDIO ${e.numero} ===`, ...e.fatos)
  }
  linhas.push(
    '',
    '=== FIM DOS FATOS ===',
    '',
    `Devolva EXATAMENTE os episódios ${lista}, cada um com um título curto e um resumo fiel do que acontece nele, ` +
      'usando só os fatos listados para esse episódio: não invente fatos, nomes, números nem personagens que não estão neles. ' +
      `Devolva também em "enredo" o resumo da história até o fim destes episódios, juntando o resumo anterior e os fatos novos, com até ${RESUMO_ACUMULADO_MAXIMO} caracteres. ` +
      'Não escreva as cenas agora.',
    '',
    'Responda SOMENTE com JSON válido (sem markdown, sem comentários), neste formato:',
    '{"ok": true, "enredo": "Resumo da história até aqui.", ' +
      '"personagens": [{"nome": "Ana", "descricao_visual": "Mulher de uns 30 anos, pele clara, cabelo castanho longo, vestido verde", "descricao_visual_en": "Woman around 30, fair skin, long brown hair, green dress", "genero": "feminino", "faixa_etaria": "adulto"}], ' +
      `"episodios": [{"numero": ${numeros[0] ?? 1}, "titulo": "Título curto", "resumo": "O que acontece no episódio."}]}`,
    '',
    `Regras: "enredo" com pelo menos 1 caractere; "episodios" com EXATAMENTE ${numeros.length === 1 ? '1 item' : `${numeros.length} itens`}, ` +
      `com "numero" igual a ${lista}, nessa ordem, cada um com "titulo" e "resumo" (strings ≥ 1 caractere); ` +
      REGRA_ELENCO_LOTE,
  )
  const ajuste = instrucao?.trim() ?? ''
  if (ajuste !== '') linhas.push(`Ajuste pedido pelo usuário: ${ajuste}`)
  return linhas.join('\n')
}

function texto_ou_vazio(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : ''
}

export function validar_plano_fatos(json: unknown, numeros: number[]): { valor: PlanoFatos } | { erros: string[] } {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { erros: ['a resposta deve ser um objeto JSON'] }
  }
  const obj = json as Record<string, unknown>
  const erros: string[] = []
  if (obj.ok !== true) erros.push('"ok" deve ser true')
  const enredo = texto_ou_vazio(obj.enredo)
  if (enredo === '') erros.push('"enredo" vazio')
  const r_personagens = esquema_personagens.safeParse(obj.personagens ?? [])
  if (!r_personagens.success) {
    for (const i of r_personagens.error.issues) erros.push(`campo "personagens.${i.path.join('.')}" inválido`)
  }
  const episodios: EpisodioPlano[] = []
  if (!Array.isArray(obj.episodios)) {
    erros.push('"episodios" ausente')
  } else {
    obj.episodios.forEach((bruto, i) => {
      const e = (typeof bruto === 'object' && bruto !== null ? bruto : {}) as Record<string, unknown>
      const titulo = texto_ou_vazio(e.titulo)
      const resumo = texto_ou_vazio(e.resumo)
      if (titulo === '') erros.push(`episódio ${i + 1}: "titulo" vazio`)
      if (resumo === '') erros.push(`episódio ${i + 1}: "resumo" vazio`)
      episodios.push({ numero: e.numero as number, titulo, resumo })
    })
    const devolvidos = episodios.map((e) => e.numero)
    if (devolvidos.length !== numeros.length || devolvidos.some((n, i) => n !== numeros[i])) {
      erros.push(`"episodios" deve ter exatamente os números ${numeros.join(', ')} (veio ${devolvidos.join(', ')})`)
    }
  }
  if (erros.length > 0 || !r_personagens.success) return { erros }
  return { valor: { enredo, personagens: r_personagens.data, episodios } }
}

// Episódios seguidos até `CARACTERES_POR_LOTE` de fatos somados (pelo menos 1 por lote).
export function lotes_de_episodios(episodios: EpisodioDeFatos[]): EpisodioDeFatos[][] {
  const lotes: EpisodioDeFatos[][] = []
  let atual: EpisodioDeFatos[] = []
  let soma = 0
  for (const e of episodios) {
    const tamanho = e.fatos.reduce((s, f) => s + f.length + 1, 0)
    if (atual.length > 0 && soma + tamanho > CARACTERES_POR_LOTE) {
      lotes.push(atual)
      atual = []
      soma = 0
    }
    atual.push(e)
    soma += tamanho
  }
  if (atual.length > 0) lotes.push(atual)
  return lotes
}

// Chama o Ollama lote a lote, levando o enredo e o elenco adiante. Nada é gravado aqui.
export async function planejar_episodios_dos_fatos(
  chat: FuncaoChatOllama,
  modelo: string,
  projeto: Pick<Projeto, 'titulo' | 'descricao'>,
  cadastrados: Personagem[],
  episodios: EpisodioDeFatos[],
  deps: DepsEnredo,
  resumo_inicial: string = '',
): Promise<PlanoFatos> {
  const lotes = lotes_de_episodios(episodios)
  const devolvidos: PlanoFatos['personagens'] = []
  const planejados: EpisodioPlano[] = []
  let enredo = resumo_inicial
  for (let k = 0; k < lotes.length; k++) {
    deps.reportar?.(10 + Math.round((80 * k) / lotes.length), `Planejando os episódios: parte ${k + 1} de ${lotes.length}`)
    const numeros = lotes[k].map((e) => e.numero)
    const conhecidos = new Set(cadastrados.map((p) => chave_nome(p.nome)))
    const elenco = [...cadastrados, ...devolvidos.filter((p) => !conhecidos.has(chave_nome(p.nome)))]
      .map((p) => ({ nome: p.nome, descricao_visual: p.descricao_visual }))
    const prompt = montar_prompt_plano_fatos(projeto, elenco, lotes[k], deps.instrucao, enredo)
    let validacao = validar_plano_fatos(await chamar_ollama_json(chat, pedido_das_fases(modelo, prompt), deps.signal), numeros)
    if ('erros' in validacao) {
      const novo = prompt_nova_tentativa_fatos(prompt, validacao.erros)
      validacao = validar_plano_fatos(await chamar_ollama_json(chat, pedido_das_fases(modelo, novo), deps.signal), numeros)
      if ('erros' in validacao) {
        throw new ErroOperacional(
          `Resposta do Ollama não passou na validação na parte ${k + 1} de ${lotes.length} dos episódios (${validacao.erros.join('; ')}).`,
          'Gere os episódios de novo ou use um modelo maior, que siga o formato e os números de episódio pedidos.',
        )
      }
    }
    enredo = validacao.valor.enredo.slice(0, RESUMO_ACUMULADO_MAXIMO).trim()
    devolvidos.push(...validacao.valor.personagens)
    planejados.push(...validacao.valor.episodios)
  }
  return { enredo, personagens: devolvidos, episodios: planejados }
}
