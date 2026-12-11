// imagem-real-por-cena · D4–D7 · Montador puro do prompt de imagem de uma cena.
// Sem I/O: recebe os dados já lidos e devolve prompt positivo/negativo, seed e dimensões.
import type { DatabaseSync } from 'node:sqlite'
import { VISUAIS } from '../modelos/visuais'
import { computar_seed_cena } from '../roteiro/enredo'
import { listar_personagens } from '../personagens/personagens'
import type { Projeto } from '../projetos/projetos'
import { escolher_referencias, legenda_referencias, type ReferenciaCena } from './referencias_cena'

export interface CenaPrompt {
  projeto_id: string
  ordem: number
  descricao: string
  // projetos-e-cast · 3.2b · descrição visual em inglês do modelo; base do positivo quando existe.
  prompt_visual?: string | null
  seed: string | null
  texto_fala?: string | null
  falante?: string | null
  // Nomes do cast gravados na geração (null/ausente: cenas antigas, busca no texto).
  presentes?: string[] | null
  // Nome da ficha de cenário da cena (coluna cenas.cenario); null/ausente: sem cenário.
  cenario?: string | null
  // Parte da fala dividida (0 = cena inteira/1ª parte); muda seed e enquadramento.
  variacao?: number
}

export interface PersonagemPrompt {
  // referencias-visuais · 4.1 · id da ficha e referência aprovada (colunas da migração 008); ausentes = sem referência.
  id?: string
  referencia_assinatura?: string | null
  referencia_aprovada_em?: number | null
  nome: string
  descricao_visual: string
  // Lado inglês da ficha: é o que entra no positivo (a ficha em português nunca entra).
  descricao_visual_en?: string | null
  seed: string
  criado_em: number
  // Tipo da ficha; ausente = personagem.
  tipo?: 'personagem' | 'objeto' | 'cenario'
}

export interface EntradaPromptCena {
  cena: CenaPrompt
  personagens: readonly PersonagemPrompt[]
  // kits-e-motores · 2.2 · texto de estilo do visual do projeto (null/ausente: personalizado ou sem visual).
  estilo_visual?: string | null
  resolucao: '720p' | '1080p'
}

export interface SaidaPromptCena {
  positivo: string
  negativo: string
  seed: number
  largura: number
  altura: number
  presentes: string[]
  // referencias-visuais · 4.1 · referências que a cena consulta (na ordem das imagens) e fichas sem referência.
  referencias: ReferenciaCena[]
  sem_referencia: string[]
}

export const LIMITE_POSITIVO = 1200
export const SUFIXO_POSITIVO = 'cinematic still, detailed, high quality, consistent character design'
export const ENQUADRAMENTOS = ['', 'close-up shot', 'medium shot', 'over-the-shoulder shot', 'wide shot']
export const NEGATIVO_PADRAO =
  'blurry, lowres, deformed, bad anatomy, extra limbs, text, watermark, logo, jpeg artifacts, floating objects'

// D6: 48 bits, inteiro seguro (mesma regra do antigo `seed_cena`).
export function seed_de_hex(hex: string): number {
  return Number.parseInt(hex.slice(0, 12), 16)
}

// D4: NFD sem acentos, minúsculas.
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function escapar_regex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function nome_presente(nome_normalizado: string, texto_normalizado: string): boolean {
  const re = new RegExp(`(^|[^a-z0-9])${escapar_regex(nome_normalizado)}([^a-z0-9]|$)`)
  return re.test(texto_normalizado)
}

// kits-e-motores · 5.1 · O FLUX.2 klein gera na resolução do projeto; o latente pede múltiplos de 16,
// então o 1080p sai com 1088 de altura (o vídeo recorta para 1080).
export function dimensoes_imagem(resolucao: '720p' | '1080p'): { largura: number; altura: number } {
  return resolucao === '1080p' ? { largura: 1920, altura: 1088 } : { largura: 1280, altura: 720 }
}

function montar_positivo(descricao: string, fichas: string[], estilo_visual: string | null = null, limite = LIMITE_POSITIVO): string {
  // kits-e-motores · 2.2 · o estilo do visual fecha o positivo (fica no sufixo, que o corte nunca remove).
  const sufixo = [SUFIXO_POSITIVO, (estilo_visual ?? '').trim()].filter(Boolean).join(', ')
  const base = descricao.trim().replace(/[.\s]+$/, '')
  const monta = (lista: string[]): string =>
    [base ? `${base}.` : '', lista.length ? `${lista.join('; ')}.` : '', sufixo]
      .filter(Boolean)
      .join(' ')
  let atual = [...fichas]
  let texto = monta(atual)
  // Corta as fichas pelo fim: remove inteiras, depois encurta a última.
  while (texto.length > limite && atual.length > 1) {
    atual = atual.slice(0, -1)
    texto = monta(atual)
  }
  if (texto.length > limite && atual.length === 1) {
    const excesso = texto.length - limite
    const ficha = atual[0]
    atual = [ficha.slice(0, Math.max(0, ficha.length - excesso - 1)).trimEnd()].filter(Boolean)
    texto = monta(atual)
  }
  if (texto.length > limite) {
    // Último recurso: descrição enorme, sem fichas.
    const sobra = limite - sufixo.length - 2
    texto = `${base.slice(0, Math.max(0, sobra))}. ${sufixo}`.slice(0, limite)
  }
  return texto
}

// Personagens presentes na cena (gravados na geração ou, nas cenas antigas, achados no texto/falante),
// em ordem de criação. Usado pelo montador do prompt e pela checagem de pendência do inglês.
export function personagens_presentes<P extends PersonagemPrompt>(cena: CenaPrompt, personagens: readonly P[]): P[] {
  const ordenados = [...personagens].sort((a, b) => a.criado_em - b.criado_em)
  const texto_busca = normalizar(`${cena.descricao} ${cena.texto_fala ?? ''}`)
  const falante = cena.falante ? normalizar(cena.falante).trim() : ''
  const gravados = Array.isArray(cena.presentes) ? new Set(cena.presentes.map((n) => normalizar(n).trim())) : null
  return ordenados.filter((p) => {
    const nome = normalizar(p.nome).trim()
    if (!nome) return false
    if (gravados) return gravados.has(nome)
    // Fallback (cenas antigas): só personagens são detectados pelo texto.
    if ((p.tipo ?? 'personagem') !== 'personagem') return false
    return nome === falante || nome_presente(nome, texto_busca)
  })
}

export function montar_prompt_cena(entrada: EntradaPromptCena): SaidaPromptCena {
  const { cena, resolucao } = entrada
  const presentes = personagens_presentes(cena, entrada.personagens).filter((p) => (p.tipo ?? 'personagem') !== 'cenario')
  const falante = cena.falante ? normalizar(cena.falante).trim() : ''

  const principal =
    presentes.find((p) => falante && normalizar(p.nome).trim() === falante && (p.tipo ?? 'personagem') === 'personagem') ??
    presentes.find((p) => (p.tipo ?? 'personagem') === 'personagem')
  const hex_cena = cena.seed && cena.seed.length >= 12 ? cena.seed : computar_seed_cena(cena.projeto_id, cena.ordem)
  const variacao = cena.variacao && cena.variacao > 0 ? Math.floor(cena.variacao) : 0
  const seed_base = principal ? seed_de_hex(principal.seed) : seed_de_hex(hex_cena)
  const seed = (seed_base + variacao * 7919) % 2 ** 48
  const enquadramento = ENQUADRAMENTOS[variacao % ENQUADRAMENTOS.length]
  // Só o prompt_visual (inglês) é base: a descrição em português nunca entra no prompt.
  const base_visual = (cena.prompt_visual ?? '').trim()

  const cenario_nome = cena.cenario ? normalizar(cena.cenario).trim() : ''
  const ficha_cenario = cenario_nome
    ? entrada.personagens.filter((p) => p.tipo === 'cenario' && normalizar(p.nome).trim() === cenario_nome).slice(0, 1)
    : []
  // Ordem (D5): personagens, objetos, cenário; o corte pelo fim tira o cenário primeiro.
  const ordenadas = [
    ...presentes.filter((p) => (p.tipo ?? 'personagem') === 'personagem'),
    ...presentes.filter((p) => p.tipo === 'objeto'),
    ...ficha_cenario,
  ]
  const fichas = ordenadas
    .filter((p) => (p.descricao_visual_en ?? '').trim() !== '')
    .map((p) => `${p.nome}: ${(p.descricao_visual_en ?? '').trim().replace(/[.;,\s]+$/, '')}`)
  const { largura, altura } = dimensoes_imagem(resolucao)
  const cabeca = [enquadramento, base_visual].filter(Boolean).join(', ')
  // referencias-visuais · 4.1 (D7) · a legenda abre o positivo; o corte só age no resto, que cabe no que sobra do limite.
  const { referencias, sem_referencia } = escolher_referencias({
    presentes,
    cenario: ficha_cenario[0] ?? null,
    falante_id: principal?.id && falante && normalizar(principal.nome).trim() === falante ? principal.id : null,
  })
  const legenda = legenda_referencias(referencias)
  const corpo = montar_positivo(cabeca, fichas, entrada.estilo_visual ?? null, LIMITE_POSITIVO - (legenda ? legenda.length + 1 : 0))
  return {
    positivo: legenda ? `${legenda} ${corpo}` : corpo,
    negativo: NEGATIVO_PADRAO,
    seed,
    largura,
    altura,
    presentes: presentes.map((p) => p.nome),
    referencias,
    sem_referencia,
  }
}

export function ler_presentes(bruto: string | null | undefined): string[] | null {
  if (!bruto) return null
  try {
    const v = JSON.parse(bruto)
    return Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string') : null
  } catch {
    return null
  }
}

// kits-e-motores · 2.2 · texto de estilo do visual; 'personalizado', nulo ou desconhecido: sem estilo.
export function estilo_do_visual(visual: string | null | undefined): string | null {
  return VISUAIS.find((v) => v.id === visual)?.estilo_prompt ?? null
}

// referencias-visuais · 4.1 · Junta às fichas as colunas da referência aprovada (migração 008), lidas direto do banco.
function com_referencias<P extends PersonagemPrompt & { id: string }>(banco: DatabaseSync, projeto_id: string, fichas: P[]): P[] {
  const linhas = banco
    .prepare('SELECT id, referencia_assinatura AS a, referencia_aprovada_em AS t FROM personagens WHERE projeto_id = ?')
    .all(projeto_id) as { id: string; a: string | null; t: number | null }[]
  const por_id = new Map(linhas.map((l) => [l.id, l]))
  return fichas.map((f) => ({ ...f, referencia_assinatura: por_id.get(f.id)?.a ?? null, referencia_aprovada_em: por_id.get(f.id)?.t ?? null }))
}

// movimento-real-comfyui · D12 · Lê a cena e os personagens do banco e monta o prompt (usado pela rota de
// imagem e pelo enfileiramento do vídeo).
export function prompt_da_cena(banco: DatabaseSync, projeto: Projeto, ordem: number): SaidaPromptCena {
  const linha = banco
    .prepare('SELECT descricao, prompt_visual, seed, texto_fala, falante, presentes, cenario, variacao FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto.id, ordem) as
    | { descricao?: string | null; prompt_visual?: string | null; seed?: string | null; texto_fala?: string | null; falante?: string | null; presentes?: string | null; cenario?: string | null; variacao?: number | null }
    | undefined
  const descricao = (linha?.descricao ?? '').trim() || projeto.titulo
  return montar_prompt_cena({
    cena: {
      projeto_id: projeto.id,
      ordem,
      descricao,
      prompt_visual: linha?.prompt_visual ?? null,
      seed: linha?.seed ?? null,
      texto_fala: linha?.texto_fala ?? null,
      falante: linha?.falante ?? null,
      presentes: ler_presentes(linha?.presentes),
      cenario: linha?.cenario ?? null,
      variacao: linha?.variacao ?? 0,
    },
    personagens: com_referencias(banco, projeto.id, listar_personagens(banco, projeto.id)),
    estilo_visual: estilo_do_visual(projeto.visual),
    resolucao: projeto.resolucao,
  })
}
