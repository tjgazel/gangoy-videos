// F1 · T-4 · Geração de enredo via Ollama (C-3, C-4).
// DT-3: seed cena = hex(sha256(projeto_id + ":cena:" + ordem)) — determinístico, 1-based.
// DT-5: re-gerar substitui as cenas (DELETE + INSERT — sem histórico em F1).
// DT-6: Ollama injetável — `chat` é parâmetro opcional (default: produção real).
// ErroOperacional: padrão F0 C-8 — `mensagem` + `sugestao` estruturadas para a API.
import { ErroOperacional } from '../nucleo/erros'
import { ler_duracao_min } from '../formatos/ler_formato'
import { createHash, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Projeto } from '../projetos/projetos'
import type { Personagem } from '../personagens/personagens'
import { listar_personagens, inserir_personagem_do_modelo, completar_semente, so_personagens, type TipoFicha } from '../personagens/personagens'
import { escolher_voz, type FaixaEtaria, type VozBanco } from '../voz/voz'
import { vozes_do_elenco } from '../voz/vozes_locais'
import { idioma_do_projeto } from '../voz/palavras_cena'
import { obter_projeto } from '../projetos/projetos'
import { obter_config } from '../nucleo/banco'
import { faixa_duracao } from '../modelos/visuais'
import {
  validar_enredo, esquema_plano, esquema_lote_documento, esquema_episodio, type EnredoOllama, type PlanoOllama, type LoteDocumentoOllama, type EpisodioOllama,
} from './esquema_enredo'
import { validar } from '../nucleo/validar'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { construir_pedido_chat, chat_ollama, calcular_num_ctx, type PedidoChatOllama } from '../ollama/servico_ollama'
import { dividir_em_blocos, dividir_paginas_em_partes, type PaginaDocumento, type ParteDocumento } from '../documento/documento'
import { limpar_rubrica } from '../voz/fala'
import { memoria_ate } from './memoria_episodio'
import { par_desatualizado, hash_par } from '../traducao/pares_traducao'
import { garantir_ingles } from '../traducao/ingles'
import {
  listar_fatos, estimar, dividir_fatos_em_episodios, texto_das_paginas, paginas_dos_fatos, ultimo_episodio_com_cenas,
  redistribuir_fatos, type Fato,
} from '../documento/fatos_documento'
import { planejar_episodios_dos_fatos } from '../documento/plano_fatos'
import { bloco_da_entrada, lembrete_idioma, type EntradaFormato } from './bloco_formato'
import { bloco_pacote, type PacoteDoBloco } from './bloco_pacote'
import { exigir_pacote_aprovado, gravar_assinatura_roteiro } from './pacote_do_roteiro'
import { ler_entrada_formato } from './ler_entrada_formato'
import { termos_sem_fonte } from '../documento/conferencia_invertida'

// DT-6: função injetável — em testes, troca-se a implementação sem tocar no módulo.
// projetos-e-cast · D-7 · `signal` do job: cancelar aborta a chamada ao Ollama.
export type FuncaoChatOllama = (pedido: PedidoChatOllama, signal?: AbortSignal) => Promise<unknown>

// DT-3: seed cena = hex(sha256(projeto_id + ":cena:" + ordem)); função pura.
export function computar_seed_cena(projeto_id: string, ordem: number): string {
  return createHash('sha256').update(`${projeto_id}:cena:${ordem}`).digest('hex')
}

// projetos-e-cast · D-2 · Teto de cenas: `config.enredo_max_cenas`, padrão 30, limitado a 1–120.
export const TETO_CENAS_PADRAO = 30
export const TETO_CENAS_MAXIMO = 120

// Teto de cenas de um bloco de episódio: cenas têm de 3 a 6 s, então um bloco de `limite_s` segundos
// pode precisar de até ceil(limite_s / 3) cenas. O teto configurado vale como mínimo; nunca passa de 120.
export const DURACAO_MINIMA_CENA_S = 3

export function teto_do_bloco(teto_config: number, limite_s: number): number {
  return Math.min(TETO_CENAS_MAXIMO, Math.max(teto_config, Math.ceil(limite_s / DURACAO_MINIMA_CENA_S)))
}

export function ler_teto_cenas(banco: DatabaseSync): number {
  const bruto = obter_config(banco, 'enredo_max_cenas')
  if (bruto === null || !/^\d+$/.test(bruto.trim())) return TETO_CENAS_PADRAO
  const valor = Number(bruto.trim())
  if (valor < 1) return TETO_CENAS_PADRAO
  return Math.min(valor, TETO_CENAS_MAXIMO)
}

// A ficha é usada para desenhar o personagem sempre igual: só aparência, nunca papel ou parentesco.
export const REGRA_APARENCIA =
  '"descricao_visual" e "descricao_visual_en" descrevem SÓ a aparência física, para o personagem ser desenhado sempre igual: ' +
  'idade aproximada, pele, cabelo, rosto, corpo e roupa (para animais e seres: espécie, cor, tamanho e marcas). ' +
  'Nunca o papel na história nem o parentesco (errado: "lavrador, filho de Adão"; certo: "homem de uns 25 anos, pele morena, cabelo preto curto, barba rala, túnica de linho marrom"). ' +
  'Se o texto não descrever a aparência, crie uma aparência coerente com a época e o lugar da história.'

// DT-6: prompt pt-BR — função pura, testável em isolamento.
// projetos-e-cast · D-2/D-4/D-5: o modelo decide quantas cenas (até o teto), a duração de cada
// uma, o visual das sementes do cast e os personagens novos; `prompt_visual` em inglês (3.2b).
export function montar_prompt(
  projeto: Pick<Projeto, 'titulo' | 'descricao'> & Partial<Pick<Projeto, 'num_cenas'>>,
  personagens: Personagem[],
  teto_cenas: number = TETO_CENAS_PADRAO,
): string {
  const com_visual = personagens.filter((p) => p.descricao_visual.trim() !== '')
  const sementes = personagens.filter((p) => p.descricao_visual.trim() === '')
  const cast = com_visual.length > 0
    ? com_visual.map((p) => `${p.nome} — ${p.descricao_visual}`).join('; ')
    : '(nenhum personagem descrito)'
  // F3 · T-3.2 · falante: "narrador" ou nome de personagem; projetos-e-cast · D-5: um nome novo
  // vira personagem, desde que declarado em "personagens".
  const falantes = descrever_falantes(personagens)
  const linhas = [
    'Você é um roteirista de vídeos. Escreva um enredo narrativo curto.',
    '',
    `Projeto: "${projeto.titulo}"`,
    `Descrição: ${projeto.descricao || '(não fornecida)'}`,
    `Personagens: ${cast}`,
  ]
  if (sementes.length > 0) {
    linhas.push(
      `Personagens sem visual: descreva o visual (em "descricao_visual", em português, e em "descricao_visual_en", a mesma descrição em inglês) e o gênero de ${sementes.map((p) => p.nome).join(', ')} na lista "personagens".`,
    )
  }
  linhas.push(
    '',
    `Decida quantas cenas a história precisa, no máximo ${teto_cenas} cenas, e a duração de cada uma.`,
    '',
    'Responda SOMENTE com JSON válido (sem markdown, sem comentários), neste formato:',
    '{"ok": true, "enredo": "Texto narrativo.", "personagens": [{"nome": "Ana", "descricao_visual": "Mulher de uns 30 anos, pele clara, cabelo castanho longo, vestido verde", "descricao_visual_en": "Woman around 30, fair skin, long brown hair, green dress", "genero": "feminino", "faixa_etaria": "adulto"}], ' +
      `"cenas": ${EXEMPLO_CENAS}}`,
    '',
    'Regras: "enredo" com pelo menos 1 caractere; "cenas" com 1 a ' + `${teto_cenas} itens; ` +
      regras_cena(falantes) +
      '"personagens" lista os personagens novos e os sem visual; "genero" é "feminino", "masculino" ou null; "faixa_etaria" é "crianca", "adulto" ou "idoso". ' +
      REGRA_APARENCIA,
  )
  return linhas.join('\n')
}

// episodios-e-documento · 4.3 · Trecho do formato de cena comum ao prompt único e ao da fase 2.
const EXEMPLO_CENAS =
  '[{"ordem": 1, "descricao": "Descrição da cena 1", "prompt_visual": "young woman walking on a beach, golden hour, wide shot", ' +
  '"prompt_visual_pt": "jovem caminhando numa praia, hora dourada, plano aberto", ' +
  '"prompt_movimento": "waves roll in, slow camera pan right", "prompt_movimento_pt": "ondas chegando, câmera girando devagar para a direita", ' +
  '"texto_fala": "Fala curta da cena.", "falante": "narrador", "duracao_s": 5}]'

function regras_cena(falantes: string, faixa: { pedir_min: number; max: number } = { pedir_min: 3, max: 6 }): string {
  return 'cada cena com "ordem" (inteiro ≥ 1), "descricao" (string ≥ 1 caractere), ' +
    '"prompt_visual" (descrição visual curta em inglês, de até 400 caracteres: sujeito, ação, cenário, luz e enquadramento; ' +
    'sem nomes próprios, descreva os personagens pela aparência), ' +
    '"prompt_visual_pt" (a mesma descrição visual em português), ' +
    '"prompt_movimento" (em inglês, até 200 caracteres: o que se move na cena e o movimento da câmera), ' +
    '"prompt_movimento_pt" (o mesmo movimento em português), ' +
    `"texto_fala" (1 a 3 falas curtas da cena, ou "" se a cena for só visual), "falante" (${falantes}) e ` +
    `"duracao_s" (inteiro de ${faixa.pedir_min} a ${faixa.max} segundos, o tempo que a cena precisa). `
}

function descrever_falantes(personagens: Personagem[]): string {
  return personagens.length > 0
    ? `"narrador" ou um dos personagens do projeto (${personagens.map((p) => p.nome).join(', ')}), ou um personagem novo declarado em "personagens"`
    : '"narrador" ou um personagem novo declarado em "personagens"'
}

export interface Cena {
  id: string
  projeto_id: string
  ordem: number
  descricao: string
  // F3 · T-3.2 · Fala da cena e quem fala (spec enredo-cenas); nulas em
  // linhas pré-F3 (migration 007: TEXT NULL).
  texto_fala: string | null
  falante: string | null
  // projetos-e-cast · duração da cena em segundos (3 a 6; migration 012, padrão 5).
  duracao_s: number
  // projetos-e-cast · 3.2b · descrição visual em inglês (migration 012); nula nas cenas antigas.
  prompt_visual: string | null
  seed: string
  criado_em: number
  // episodios-e-documento · D1 · episódio da cena (migration 016, padrão 1); `ordem` segue global.
  episodio: number
  // Migration 018 · nomes canônicos do cast presentes na cena; null nas antigas ou sem `presentes`.
  presentes: string[] | null
  // Migration 018 · variação da cena (padrão 0).
  variacao: number
  // Migration 026 · pares português/inglês; `prompt_visual` é o lado inglês do visual.
  prompt_visual_pt: string | null
  prompt_movimento: string | null
  prompt_movimento_pt: string | null
  traducao_desatualizada: { visual: boolean; movimento: boolean }
  // vozes-gratis · 3.3 · Migration 037 · checagem de pronúncia gravada pelo job de voz; null até checar.
  // Opcionais: a cena recém-gerada ainda não os tem; `listar_cenas` sempre os preenche.
  pronuncia_estado?: 'ok' | 'revisar' | 'nao_verificada' | null
  pronuncia_semelhanca?: number | null
  pronuncia_trecho?: { esperado: string; ouvido: string } | null
  pronuncia_em?: number | null
}

export interface ResultadoEnredo {
  enredo: string
  cenas: Cena[]
}

function extrair_conteudo(resposta: unknown): string {
  const conteudo: unknown = (resposta as { message?: { content?: string } })?.message?.content
  if (typeof conteudo !== 'string') {
    throw new ErroOperacional(
      'Ollama não devolveu um conteúdo de texto na resposta.',
      'Use um modelo de linguagem (não de visão) para gerar o enredo.',
    )
  }
  return conteudo
}

export function listar_cenas(banco: DatabaseSync, projeto_id: string): Cena[] {
  const linhas = banco
    .prepare('SELECT * FROM cenas WHERE projeto_id = ? ORDER BY ordem ASC')
    .all(projeto_id) as Array<Record<string, unknown>>
  return linhas.map((l) => ({
    id: l.id as string,
    projeto_id: l.projeto_id as string,
    ordem: l.ordem as number,
    descricao: l.descricao as string,
    texto_fala: (l.texto_fala as string | null) ?? null,
    falante: (l.falante as string | null) ?? null,
    duracao_s: l.duracao_s as number,
    prompt_visual: (l.prompt_visual as string | null) ?? null,
    seed: l.seed as string,
    criado_em: l.criado_em as number,
    episodio: (l.episodio as number | null) ?? 1,
    presentes: ler_presentes(l.presentes),
    variacao: (l.variacao as number | null) ?? 0,
    prompt_visual_pt: (l.prompt_visual_pt as string | null) ?? null,
    prompt_movimento: (l.prompt_movimento as string | null) ?? null,
    prompt_movimento_pt: (l.prompt_movimento_pt as string | null) ?? null,
    traducao_desatualizada: {
      visual: par_desatualizado(
        (l.prompt_visual_pt as string | null) ?? null,
        (l.prompt_visual as string | null) ?? null,
        (l.sinc_visual as string | null) ?? null,
      ),
      movimento: par_desatualizado(
        (l.prompt_movimento_pt as string | null) ?? null,
        (l.prompt_movimento as string | null) ?? null,
        (l.sinc_movimento as string | null) ?? null,
      ),
    },
    pronuncia_estado: (l.pronuncia_estado as Cena['pronuncia_estado'] | undefined) ?? null,
    pronuncia_semelhanca: (l.pronuncia_semelhanca as number | null | undefined) ?? null,
    pronuncia_trecho: ler_trecho_pronuncia(l.pronuncia_trecho),
    pronuncia_em: (l.pronuncia_em as number | null | undefined) ?? null,
  }))
}

// `cenas.pronuncia_trecho` é o JSON {esperado, ouvido}; NULL ou JSON inválido viram null.
function ler_trecho_pronuncia(valor: unknown): { esperado: string; ouvido: string } | null {
  if (typeof valor !== 'string') return null
  try {
    const t = JSON.parse(valor) as { esperado?: unknown; ouvido?: unknown }
    return typeof t?.esperado === 'string' && typeof t?.ouvido === 'string' ? { esperado: t.esperado, ouvido: t.ouvido } : null
  } catch {
    return null
  }
}

// `cenas.presentes` é um JSON array de nomes; NULL ou JSON inválido viram null.
function ler_presentes(valor: unknown): string[] | null {
  if (typeof valor !== 'string') return null
  try {
    const lista: unknown = JSON.parse(valor)
    return Array.isArray(lista) && lista.every((n) => typeof n === 'string') ? lista : null
  } catch {
    return null
  }
}

type GeneroPersonagem = 'feminino' | 'masculino' | null

// projetos-e-cast · D-5 · Comparação de nomes: trim, sem diferenciar maiúsculas.
// roteiro-e-objetos · 1.4: sem diferenciar maiúsculas nem acentos (modelos locais escrevem "Leo" por "Léo").
export function chave_nome(nome: string): string {
  return nome.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// Verificação na tela: modelos locais escrevem a fala como `Lia: 'texto' - rubrica`, às vezes com o
// falante errado. Remove o prefixo "Nome:" (quando o nome é do cast, do enredo ou "narrador"), usa-o
// como falante e fica só com o trecho entre aspas (sem rubricas). Fala sem prefixo só perde as aspas.
const ASPAS: Record<string, string> = { '"': '"', "'": "'", '“': '”', '‘': '’', '«': '»' }

function limpar_fala(texto: string): string {
  const t = texto.trim()
  const fecha = ASPAS[t[0] ?? '']
  if (fecha) {
    const fim = t.indexOf(fecha, 1)
    if (fim > 1) return limpar_rubrica(t.slice(1, fim).trim())
  }
  return limpar_rubrica(t)
}

function limpar_falas(enredo: Pick<EnredoOllama, 'personagens' | 'cenas'>, existentes: Personagem[]): void {
  const nomes = new Map<string, string>([['narrador', 'narrador']])
  for (const p of existentes) nomes.set(chave_nome(p.nome), p.nome.trim())
  for (const p of enredo.personagens) nomes.set(chave_nome(p.nome), p.nome.trim())
  for (const cena of enredo.cenas) {
    if (!cena.texto_fala) continue
    const m = /^\s*([^:"'“‘\n]{1,40}):\s*([\s\S]*)$/.exec(cena.texto_fala)
    if (m && nomes.has(chave_nome(m[1]))) {
      cena.falante = nomes.get(chave_nome(m[1]))!
      cena.texto_fala = limpar_fala(m[2])
    } else {
      cena.texto_fala = limpar_fala(cena.texto_fala)
    }
  }
}

interface FichaExtra { nome: string; descricao_visual: string; descricao_visual_en?: string }
interface FichasPlano { objetos: FichaExtra[]; cenarios: FichaExtra[] }

// Plano de cast calculado ANTES do BEGIN (só dados; a voz é escolhida na gravação).
interface PlanoCast {
  completar: Array<{ id: string; descricao_visual: string; descricao_visual_en?: string; genero: GeneroPersonagem }>
  criar: Array<{ nome: string; descricao_visual: string; descricao_visual_en?: string; genero: GeneroPersonagem; faixa_etaria?: FaixaEtaria | null }>
  // chave do nome → nome canônico (cast existente ou novo), para normalizar o `falante` das cenas.
  nome_canonico: Map<string, string>
}

// D-5: só por adição. Semente (visual vazio) é preenchida uma vez; quem já tem visual nunca muda;
// um `falante` fora do cast e de `personagens[]` vira personagem sem visual.
// episodios-e-documento · 4.2 · Também serve à fase 1, que não traz cenas (`cenas: []`).
type FonteCast = Pick<EnredoOllama, 'personagens'> & { cenas: Array<{ falante: string }> }

// O narrador não é personagem em nenhum formato: "Narrador", "O Narrador", "narradora"...
function eh_narrador(nome: string): boolean {
  return /^(o |a )?narrador(a)?$/.test(chave_nome(nome).replace(/\s+/g, ' '))
}

function planejar_cast(existentes: Personagem[], enredo: FonteCast): PlanoCast {
  const nome_canonico = new Map<string, string>()
  const por_chave = new Map<string, Personagem>()
  for (const p of existentes) {
    por_chave.set(chave_nome(p.nome), p)
    nome_canonico.set(chave_nome(p.nome), p.nome.trim())
  }
  const completar: PlanoCast['completar'] = []
  const criar: PlanoCast['criar'] = []
  const vistos = new Set<string>()
  for (const sugerido of enredo.personagens) {
    const chave = chave_nome(sugerido.nome)
    if (eh_narrador(sugerido.nome) || vistos.has(chave)) continue
    vistos.add(chave)
    const atual = por_chave.get(chave)
    if (atual) {
      if (atual.descricao_visual.trim() === '') {
        completar.push({ id: atual.id, descricao_visual: sugerido.descricao_visual.trim(), descricao_visual_en: sugerido.descricao_visual_en, genero: sugerido.genero })
      }
    } else {
      const nome = sugerido.nome.trim()
      criar.push({ nome, descricao_visual: sugerido.descricao_visual.trim(), descricao_visual_en: sugerido.descricao_visual_en, genero: sugerido.genero, faixa_etaria: sugerido.faixa_etaria ?? null })
      nome_canonico.set(chave, nome)
    }
  }
  for (const cena of enredo.cenas) {
    const chave = chave_nome(cena.falante)
    if (eh_narrador(cena.falante) || nome_canonico.has(chave)) continue
    const nome = cena.falante.trim()
    criar.push({ nome, descricao_visual: '', genero: null })
    nome_canonico.set(chave, nome)
  }
  return { completar, criar, nome_canonico }
}

// Sem `presentes` do modelo grava NULL; com, só os nomes do cast (após o sync), canônicos, sem
// repetir, mais o falante quando ele é personagem do cast.
// Com `tipos` (nome canônico → tipo da ficha, só no bloco), valem no máximo 4 personagens e 2 objetos
// dos `presentes`; o falante personagem entra sempre. Sem `tipos`, todos contam como personagem.
const MAX_PERSONAGENS_CENA = 4
const MAX_OBJETOS_CENA = 2
function presentes_da_cena(
  presentes: string[] | undefined,
  falante: string,
  nome_canonico: Map<string, string>,
  tipos?: Map<string, TipoFicha>,
): string | null {
  if (presentes === undefined) return null
  const tipo_de = (canonico: string): TipoFicha => tipos?.get(canonico) ?? 'personagem'
  const nomes: string[] = []
  let personagens = 0
  let objetos = 0
  for (const nome of presentes) {
    const canonico = nome_canonico.get(chave_nome(nome))
    if (!canonico || nomes.includes(canonico)) continue
    const tipo = tipo_de(canonico)
    if (tipo === 'personagem' && personagens < MAX_PERSONAGENS_CENA) { personagens++; nomes.push(canonico) }
    else if (tipo === 'objeto' && objetos < MAX_OBJETOS_CENA) { objetos++; nomes.push(canonico) }
  }
  const canonico_falante = nome_canonico.get(chave_nome(falante))
  if (canonico_falante && tipo_de(canonico_falante) === 'personagem' && !nomes.includes(canonico_falante)) nomes.push(canonico_falante)
  return JSON.stringify(nomes)
}

// O cenário da cena só é gravado se for ficha do tipo `cenario`; senão null.
function cenario_da_cena(
  cenario: string | undefined,
  nome_canonico: Map<string, string>,
  tipos: Map<string, TipoFicha>,
): string | null {
  if (!cenario) return null
  const canonico = nome_canonico.get(chave_nome(cenario))
  return canonico && tipos.get(canonico) === 'cenario' ? canonico : null
}

// Nomes canônicos e tipos das fichas depois do sync do bloco (existentes + novas, sem repetir nome).
function mapa_fichas_bloco(
  todas: Personagem[],
  plano: PlanoCast,
  fichas: FichasPlano,
): { nome_canonico: Map<string, string>; tipos: Map<string, TipoFicha> } {
  const nome_canonico = new Map<string, string>()
  const tipos = new Map<string, TipoFicha>()
  const juntar = (nome: string, tipo: TipoFicha) => {
    const chave = chave_nome(nome)
    if (nome_canonico.has(chave)) return
    nome_canonico.set(chave, nome.trim())
    tipos.set(nome.trim(), tipo)
  }
  for (const f of todas) juntar(f.nome, f.tipo)
  for (const n of plano.criar) juntar(n.nome, 'personagem')
  for (const f of fichas.objetos) juntar(f.nome, 'objeto')
  for (const f of fichas.cenarios) juntar(f.nome, 'cenario')
  return { nome_canonico, tipos }
}

// projetos-e-cast · D-7 · Job cancelado não grava nada (o ciclo do job o marca 'interrompido').
// Alguns modelos embrulham o JSON em ```json ... ``` mesmo com a instrução contrária.
function sem_bloco_markdown(texto: string): string {
  const m = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(texto)
  return m ? m[1] : texto
}

function abortar_se_cancelado(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new ErroOperacional('A geração do enredo foi cancelada.', 'Gere o enredo de novo quando quiser.')
  }
}

// episodios-e-documento · 4.2 · Chamada ao Ollama comum às fases: erros de comunicação, de tempo
// e de JSON viram ErroOperacional em pt-BR; cancelamento é verificado antes e depois.
export async function chamar_ollama_json(
  chat: FuncaoChatOllama,
  pedido: PedidoChatOllama,
  signal: AbortSignal | undefined,
): Promise<unknown> {
  let resposta: unknown
  try {
    resposta = await chat(pedido, signal)
  } catch (erro: unknown) {
    abortar_se_cancelado(signal)
    if (erro instanceof Error && erro.name === 'TimeoutError') {
      throw new ErroOperacional(
        'O Ollama não respondeu dentro de 5 minutos.',
        'Gere de novo ou escolha um modelo menor na criação do projeto.',
      )
    }
    const msg = erro instanceof Error ? erro.message : String(erro)
    throw new ErroOperacional(
      `Falha ao comunicar com Ollama: ${msg}`,
      'Verifique se o Ollama está rodando e o modelo selecionado está instalado.',
    )
  }

  abortar_se_cancelado(signal)
  const conteudo = extrair_conteudo(resposta)
  // A resposta parou no limite de contexto: o JSON veio pela metade.
  if ((resposta as { done_reason?: unknown } | null)?.done_reason === 'length') {
    throw new ErroOperacional(
      'A resposta do Ollama foi cortada antes de terminar (limite de contexto).',
      'Gere de novo; se repetir, escolha um intervalo de páginas menor ou um modelo com janela de contexto maior.',
    )
  }

  try {
    return JSON.parse(sem_bloco_markdown(conteudo))
  } catch {
    throw new ErroOperacional(
      'A resposta do Ollama não é um JSON válido.',
      'Use um modelo de linguagem (não de visão). Verifique se o modelo devolve JSON puro, sem formatação markdown.',
    )
  }
}

// episodios-e-documento · 4.6 · D7: prompt acima de 12.000 caracteres leva `options.num_ctx`;
// abaixo disso o pedido fica como antes (sem `options`).
export const LIMITE_PROMPT_SEM_NUM_CTX = 12_000

export function pedido_das_fases(modelo: string, prompt: string): PedidoChatOllama {
  const mensagens = [{ role: 'user' as const, content: prompt }]
  const tamanho = mensagens.reduce((soma, m) => soma + m.content.length, 0)
  return construir_pedido_chat(modelo, mensagens, {
    formato_json: true,
    ...(tamanho > LIMITE_PROMPT_SEM_NUM_CTX ? { num_ctx: calcular_num_ctx(tamanho) } : {}),
  })
}

// D-6: o banco de vozes é lido antes do BEGIN, e só quando alguém precisa de voz.
// vozes-padrao · 2.2 · D5 · O banco são as vozes do VoxCPM2 do workspace (tabela `vozes_locais`),
// mesmo com o motor desligado: as padrão na ordem da lista, depois as do usuário.
// vozes-ampliadas · 3.2 · D7: só as vozes do idioma do canal do projeto (ou sem idioma).
function ler_vozes_elenco(banco: DatabaseSync, plano: PlanoCast, canal_id: string | null, projeto_id: string): VozBanco[] {
  const precisa_de_voz = plano.criar.length > 0 || plano.completar.length > 0
  return precisa_de_voz ? vozes_do_elenco(banco, idioma_do_projeto(banco, canal_id) === 'en' ? 'en' : 'pt', projeto_id) : []
}

// Antes do BEGIN: o que o modelo escreveu em português nos campos em inglês é traduzido (o Ollama
// só é chamado quando o texto parece português). Altera `cenas` e `plano` no lugar.
async function garantir_ingles_do_enredo(
  chat: FuncaoChatOllama,
  modelo: string,
  cenas: Array<{ prompt_visual: string; prompt_movimento?: string }>,
  plano: PlanoCast,
  signal?: AbortSignal,
): Promise<void> {
  const nomes = [...plano.nome_canonico.values()]
  for (const cena of cenas) {
    cena.prompt_visual = await garantir_ingles(chat, modelo, cena.prompt_visual, nomes, signal)
    if (cena.prompt_movimento?.trim()) {
      cena.prompt_movimento = await garantir_ingles(chat, modelo, cena.prompt_movimento, nomes, signal)
    }
  }
  for (const p of [...plano.completar, ...plano.criar]) {
    if (p.descricao_visual_en) p.descricao_visual_en = await garantir_ingles(chat, modelo, p.descricao_visual_en, nomes, signal)
  }
}

// Campos bilíngues da cena para o INSERT; o hash do par só existe quando os dois lados existem.
function campos_bilingues(item: {
  prompt_visual: string
  prompt_visual_pt?: string
  prompt_movimento?: string
  prompt_movimento_pt?: string
}) {
  const visual = item.prompt_visual.trim()
  const visual_pt = item.prompt_visual_pt?.trim() || null
  const movimento = item.prompt_movimento?.trim() || null
  const movimento_pt = item.prompt_movimento_pt?.trim() || null
  return {
    visual, visual_pt, movimento, movimento_pt,
    sinc_visual: visual_pt ? hash_par(visual_pt, visual) : null,
    sinc_movimento: movimento && movimento_pt ? hash_par(movimento_pt, movimento) : null,
  }
}

// Grava o plano de cast (dentro da transação de quem chama).
function gravar_cast(
  banco: DatabaseSync,
  projeto_id: string,
  personagens: Personagem[],
  plano: PlanoCast,
  vozes: VozBanco[],
  voz_narrador?: string,
  fichas: FichasPlano = { objetos: [], cenarios: [] },
): void {
  // Cast (só adição). voz-exclusiva-personagem · 1.2 · `em_uso` traz as vozes dos personagens e cresce a
  // cada voz atribuída; a voz do narrador vai como `voz_narrador`. Sem candidata, o personagem fica sem voz.
  const em_uso = so_personagens(personagens).map((p) => p.voz).filter((v): v is string => !!v)
  const voz_para = (genero: GeneroPersonagem, faixa?: FaixaEtaria | null): string | null => {
    const voz = escolher_voz(vozes, genero, em_uso, voz_narrador, faixa)
    if (voz) em_uso.push(voz)
    return voz
  }
  for (const c of plano.completar) {
    const atual = personagens.find((p) => p.id === c.id)!
    completar_semente(banco, c.id, {
      descricao_visual: c.descricao_visual,
      descricao_visual_en: c.descricao_visual_en,
      genero: c.genero,
      voz: atual.voz ? null : voz_para(atual.genero ?? c.genero, atual.faixa_etaria),
    })
  }
  for (const novo of plano.criar) {
    inserir_personagem_do_modelo(banco, projeto_id, { ...novo, voz: voz_para(novo.genero, novo.faixa_etaria) })
  }
  // Objetos e cenários: sem gênero nem voz, só acrescentando (nome já existente, de qualquer tipo, fica).
  const nomes = new Set([...personagens.map((p) => chave_nome(p.nome)), ...plano.criar.map((n) => chave_nome(n.nome))])
  const extras: Array<[TipoFicha, FichaExtra[]]> = [['objeto', fichas.objetos], ['cenario', fichas.cenarios]]
  for (const [tipo, lista] of extras) {
    for (const f of lista) {
      const chave = chave_nome(f.nome)
      if (nomes.has(chave)) continue
      nomes.add(chave)
      inserir_personagem_do_modelo(banco, projeto_id, {
        nome: f.nome.trim(), descricao_visual: f.descricao_visual.trim(), descricao_visual_en: f.descricao_visual_en,
        genero: null, voz: null, tipo,
      })
    }
  }
}

// Gera o enredo: chama Ollama, valida o JSON (strict), grava no banco.
// DT-5: re-gerar substitui. D-3: validação e teto antes do BEGIN; cenas, enredo, `num_cenas` e
// cast numa transação (ROLLBACK em erro). Falha lança ErroOperacional (C-4).
export async function gerar_enredo(
  banco: DatabaseSync,
  projeto_id: string,
  chat: FuncaoChatOllama = (pedido, signal) => chat_ollama(pedido, undefined, signal),
  signal?: AbortSignal,
): Promise<ResultadoEnredo> {
  const projeto = obter_projeto(banco, projeto_id)
  if (!projeto) {
    throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.')
  }
  // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
  const modelo = modelo_do_sistema(banco)

  const todas_fichas = listar_personagens(banco, projeto_id)
  const personagens = so_personagens(todas_fichas)
  const teto = ler_teto_cenas(banco)
  const prompt = montar_prompt(
    { titulo: projeto.titulo, descricao: projeto.descricao },
    personagens,
    teto,
  )

  const pedido = construir_pedido_chat(
    modelo,
    [{ role: 'user', content: prompt }],
    { formato_json: true },
  )

  const json_bruto = await chamar_ollama_json(chat, pedido, signal)

  const resultado = validar_enredo(json_bruto)
  if (!resultado.valido) {
    const campos = resultado.problemas.map((p) => `"${p.campo}"`).join(', ')
    throw new ErroOperacional(
      `Resposta do Ollama não passou na validação (campos: ${campos}).`,
      'Verifique que o JSON tem "ok": true, "enredo" (string) e "cenas" (array com "descricao" string e "duracao_s" inteiro de 3 a 6).',
    )
  }
  const enredo = resultado.valor

  // D-2: acima do teto é rejeitado (nada é truncado); as cenas antigas ficam intactas.
  if (enredo.cenas.length > teto) {
    throw new ErroOperacional(
      `O modelo devolveu ${enredo.cenas.length} cenas, acima do teto de ${teto} cenas.`,
      `Gere de novo ou aumente o teto (config enredo_max_cenas, no máximo ${TETO_CENAS_MAXIMO}).`,
    )
  }

  limpar_falas(enredo, personagens)
  const plano = planejar_cast(personagens, enredo)
  await garantir_ingles_do_enredo(chat, modelo, enredo.cenas, plano, signal)

  // D-6: o banco de vozes é lido antes do BEGIN, e só quando alguém precisa de voz.
  const vozes = ler_vozes_elenco(banco, plano, projeto.canal_id, projeto.id)

  const agora = Date.now()
  const cenas: Cena[] = []
  abortar_se_cancelado(signal)
  banco.exec('BEGIN')
  try {
    gravar_cast(banco, projeto_id, todas_fichas, plano, vozes, projeto.voz_narrador)

    // DT-5: substitui as cenas; a ordem é a posição no array (o `ordem` do modelo é ignorado).
    banco.prepare('DELETE FROM cenas WHERE projeto_id = ?').run(projeto_id)
    const insert_cena = banco.prepare(`
      INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, presentes,
        prompt_visual_pt, prompt_movimento, prompt_movimento_pt, sinc_visual, sinc_movimento)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    enredo.cenas.forEach((item, indice) => {
      const canonico = plano.nome_canonico.get(chave_nome(item.falante))
      const presentes = presentes_da_cena(item.presentes, item.falante, plano.nome_canonico)
      const b = campos_bilingues(item)
      const cena: Cena = {
        id: randomUUID(),
        projeto_id,
        ordem: indice + 1,
        descricao: item.descricao,
        texto_fala: item.texto_fala,
        falante: canonico ?? 'narrador',
        duracao_s: item.duracao_s,
        prompt_visual: b.visual,
        seed: computar_seed_cena(projeto_id, indice + 1),
        criado_em: agora,
        episodio: 1,
        presentes: presentes === null ? null : (JSON.parse(presentes) as string[]),
        variacao: 0,
        prompt_visual_pt: b.visual_pt,
        prompt_movimento: b.movimento,
        prompt_movimento_pt: b.movimento_pt,
        traducao_desatualizada: {
          visual: par_desatualizado(b.visual_pt, b.visual, b.sinc_visual),
          movimento: par_desatualizado(b.movimento_pt, b.movimento, b.sinc_movimento),
        },
      }
      insert_cena.run(
        cena.id, projeto_id, cena.ordem, cena.descricao, cena.prompt_visual,
        cena.texto_fala, cena.falante, cena.duracao_s, cena.seed, agora, presentes,
        b.visual_pt, b.movimento, b.movimento_pt, b.sinc_visual, b.sinc_movimento,
      )
      cenas.push(cena)
    })

    // D-1: o texto do enredo e `num_cenas` (derivado) no projeto.
    banco
      .prepare('UPDATE projetos SET enredo = ?, num_cenas = ?, atualizado_em = ? WHERE id = ?')
      .run(enredo.enredo, cenas.length, agora, projeto_id)
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }

  return { enredo: enredo.enredo, cenas }
}

// ── episodios-e-documento · 4.2 · Fase 1: plano de episódios (D2, D3) ──────────────────────────

// D3: limites da fase 1.
export const EPISODIOS_MAXIMO = 20
// documento-por-paginas · 1.6 · D7 e D8: com documento, o teto sobe para 300 e a leitura vai em lotes.
export const EPISODIOS_MAXIMO_DOCUMENTO = 300
export const CARACTERES_POR_LOTE = 12_000
export const RESUMO_ACUMULADO_MAXIMO = 3_000
export const DURACAO_MIN_PADRAO = 5

export interface DepsEnredo {
  chat?: FuncaoChatOllama
  signal?: AbortSignal
  // 1.6: progresso da leitura em lotes (o job repassa ao `reportar` dele).
  reportar?: (progresso: number, etapa: string) => void
  // 1.5: ajuste pedido pelo usuário ao gerar o enredo; vai como uma linha nos prompts do plano.
  instrucao?: string
}

export interface EpisodioPlano {
  numero: number
  titulo: string
  resumo: string
}

// 4.9 · D9: cada bloco cobre cerca de 1,5 min; sem documento, a fase 1 pede um momento por bloco.
export const SEGUNDOS_POR_BLOCO = 90

export function num_momentos(alvo_min: number): number {
  return Math.ceil((alvo_min * 60) / SEGUNDOS_POR_BLOCO)
}

export interface ResultadoPlano {
  enredo: string
  episodios: EpisodioPlano[]
}

// Prompt pt-BR da fase 1 (função pura): enredo, cast e episódios de cerca de `duracao_min`
// minutos (±1; vêm de `formato.dados.forma.duracao_min`), cada um com `num_momentos(duracao_min)` momentos (4.9 · D9).
// formatos · 3.2 · `entrada_formato` (opcional) acrescenta o bloco "Formato da série" com o canal.
export function montar_prompt_plano(
  projeto: Pick<Projeto, 'titulo' | 'descricao'>,
  personagens: Personagem[],
  duracao_min: number = DURACAO_MIN_PADRAO,
  instrucao?: string,
  entrada_formato?: EntradaFormato,
): string {
  const com_visual = personagens.filter((p) => p.descricao_visual.trim() !== '')
  const sementes = personagens.filter((p) => p.descricao_visual.trim() === '')
  const cast = com_visual.length > 0
    ? com_visual.map((p) => `${p.nome} — ${p.descricao_visual}`).join('; ')
    : '(nenhum personagem descrito)'
  const minutos = duracao_min === 1 ? '1 minuto' : `${duracao_min} minutos`
  const momentos = num_momentos(duracao_min)
  const linhas = [
    'Você é um roteirista de vídeos. Planeje a história dividida em episódios curtos.',
    '',
    `Projeto: "${projeto.titulo}"`,
    `Descrição: ${projeto.descricao || '(não fornecida)'}`,
    `Personagens: ${cast}`,
  ]
  if (entrada_formato) linhas.push('', bloco_da_entrada(entrada_formato, { fase: 'plano' }))
  if (sementes.length > 0) {
    linhas.push(
      `Personagens sem visual: descreva o visual (em "descricao_visual", em português, e em "descricao_visual_en", a mesma descrição em inglês) e o gênero de ${sementes.map((p) => p.nome).join(', ')} na lista "personagens".`,
    )
  }
  linhas.push(
    '',
    `Divida a história em 1 a ${EPISODIOS_MAXIMO} episódios, cada um com cerca de ${minutos} (±1 min) de duração. ` +
      'Não escreva as cenas agora: só o enredo, o cast e o título, o resumo e os momentos de cada episódio.',
    `Cada episódio tem EXATAMENTE ${momentos} momentos: frases curtas, na ordem, cada uma com o que acontece ` +
      'num trecho de cerca de 1,5 min do episódio.',
    '',
    'Responda SOMENTE com JSON válido (sem markdown, sem comentários), neste formato:',
    '{"ok": true, "enredo": "Texto narrativo da história toda.", ' +
      '"personagens": [{"nome": "Ana", "descricao_visual": "Mulher de uns 30 anos, pele clara, cabelo castanho longo, vestido verde", "descricao_visual_en": "Woman around 30, fair skin, long brown hair, green dress", "genero": "feminino", "faixa_etaria": "adulto"}], ' +
      '"episodios": [{"titulo": "Título do episódio 1", "resumo": "O que acontece no episódio 1.", ' +
      '"momentos": ["Primeiro trecho do episódio 1.", "Segundo trecho do episódio 1."]}], ' +
      '"objetos": [{"nome": "Ovo do dragão", "descricao_visual": "Ovo grande de casca verde com manchas douradas", "descricao_visual_en": "Large egg with a green shell and golden spots"}], ' +
      '"cenarios": [{"nome": "Cabana do Léo", "descricao_visual": "Cabana de madeira com telhado de palha, à beira da praia", "descricao_visual_en": "Wooden hut with a straw roof by the beach"}]}',
    '',
    'Regras: "enredo" com pelo menos 1 caractere; ' +
      `"episodios" com 1 a ${EPISODIOS_MAXIMO} itens, na ordem da história, cada um com "titulo" e "resumo" (strings ≥ 1 caractere) ` +
      `e "momentos" (${momentos} strings não vazias); ` +
      REGRA_ELENCO_PLANO,
    REGRA_FICHAS_PLANO,
    REGRA_OBJETOS,
  )
  const ajuste = instrucao?.trim() ?? ''
  if (ajuste !== '') linhas.push(`Ajuste pedido pelo usuário: ${ajuste}`)
  linhas.push(...lembrete_idioma(entrada_formato))
  return linhas.join('\n')
}

// roteiro-e-objetos · D4: contato com objetos e seres vivos (entra no prompt do plano e no do bloco).
export const REGRA_OBJETOS =
  'Contato com objetos: quando um personagem segura, carrega ou toca um objeto, o "prompt_visual" descreve as mãos e o contato de forma concreta ' +
  '(ex.: "holding the egg with both hands against his chest"). ' +
  'Um ser que nasce, fala ou age por conta própria é personagem, não objeto; o objeto de onde ele sai continua objeto ' +
  '(ex.: o ovo é objeto e o dragão que nasce é personagem). Use nomes diferentes para o objeto e o personagem ("Ovo do dragão" e "Dragão").'

// roteiro-e-objetos · D2: fichas de objetos e lugares no plano.
const REGRA_FICHAS_PLANO =
  '"objetos" e "cenarios" (listas, vazias se não houver) trazem os objetos e os lugares que aparecem em 2 ou mais cenas ou que são importantes para o enredo, ' +
  'cada um com "nome", "descricao_visual" (aparência, em português) e "descricao_visual_en" (a mesma descrição em inglês). Não repita personagens nessas listas.'

// Fase 1 · o elenco inteiro volta em "personagens" (o sync só acrescenta; a ficha existente não muda).
const REGRA_ELENCO_PLANO =
  '"personagens" lista TODOS os personagens que falam ou aparecem na história (inclusive os já cadastrados), ' +
  'cada um com "descricao_visual" (descrição física curta, em português), "descricao_visual_en" (a mesma descrição em inglês), "genero" ("feminino", "masculino" ou null) e "faixa_etaria" ("crianca", "adulto" ou "idoso"). ' +
  REGRA_APARENCIA

// Lote do documento: só os personagens NOVOS (spec documento-historia). Repetir o elenco inteiro a
// cada lote fazia a resposta crescer até ser cortada pelo limite de contexto.
export const REGRA_ELENCO_LOTE =
  '"personagens" lista só os personagens que aparecem pela primeira vez nos trechos deste lote e que não estão em "Personagens conhecidos" (lista vazia se não houver nenhum novo), ' +
  'cada um com "descricao_visual" (descrição física curta, em português), "descricao_visual_en" (a mesma descrição em inglês), "genero" ("feminino", "masculino" ou null) e "faixa_etaria" ("crianca", "adulto" ou "idoso"). ' +
  REGRA_APARENCIA

// documento-por-paginas · 1.6 · D7: episódios seguidos até `CARACTERES_POR_LOTE` de trecho somados
// (pelo menos 1 por lote). Devolve os índices (0-based) das partes de cada lote.
export function dividir_em_lotes(partes: ParteDocumento[]): number[][] {
  const lotes: number[][] = []
  let atual: number[] = []
  let soma = 0
  partes.forEach((parte, i) => {
    if (atual.length > 0 && soma + parte.texto.length > CARACTERES_POR_LOTE) {
      lotes.push(atual)
      atual = []
      soma = 0
    }
    atual.push(i)
    soma += parte.texto.length
  })
  if (atual.length > 0) lotes.push(atual)
  return lotes
}

// documento-por-paginas · 1.6 · D7: prompt pt-BR de um lote da fase 1 com documento (função pura).
// Os trechos vêm numerados pelo número do episódio; o modelo devolve o resumo acumulado até aqui,
// os personagens do documento e EXATAMENTE um título e um resumo por episódio do lote.
export function montar_prompt_lote_documento(
  projeto: Pick<Projeto, 'titulo' | 'descricao'>,
  elenco: Array<{ nome: string; descricao_visual: string }>,
  resumo_acumulado: string,
  trechos: Array<{ numero: number; texto: string }>,
  seguir_documento: boolean = true,
  instrucao?: string,
  entrada_formato?: EntradaFormato,
): string {
  const cast = elenco.length > 0
    ? elenco.map((p) => (p.descricao_visual.trim() !== '' ? `${p.nome} — ${p.descricao_visual}` : p.nome)).join('; ')
    : '(nenhum personagem conhecido)'
  const numeros = trechos.map((t) => t.numero)
  const lista = numeros.join(', ')
  const abertura = seguir_documento
    ? 'Você é um roteirista de vídeos. A história já está escrita no documento; você a lê aos poucos, ' +
      'um lote de episódios por vez, e planeja cada episódio sem mudar os fatos.'
    : 'Você é um roteirista de vídeos. O documento é a base da história; você o lê aos poucos, ' +
      'um lote de episódios por vez, e planeja cada episódio.'
  const linhas = [
    abertura,
    '',
    `Projeto: "${projeto.titulo}"`,
    `Personagens conhecidos: ${cast}`,
  ]
  const extra = (projeto.descricao ?? '').trim()
  if (extra !== '') linhas.push(`Instrução extra do usuário: ${extra}`)
  if (entrada_formato) linhas.push('', bloco_da_entrada(entrada_formato, { fase: 'plano' }))
  linhas.push(
    '',
    'Resumo da história até aqui:',
    resumo_acumulado.trim() !== '' ? resumo_acumulado : '(vazio: este é o primeiro lote)',
    '',
    `Trechos deste lote, na ordem do texto. Cada trecho é um episódio (episódios ${lista}):`,
  )
  for (const t of trechos) {
    linhas.push('', `=== EPISÓDIO ${t.numero} ===`, t.texto)
  }
  linhas.push(
    '',
    '=== FIM DOS TRECHOS ===',
    '',
    `Devolva EXATAMENTE os episódios ${lista}, um para cada trecho, com um título e um resumo do que acontece no trecho. ` +
      `Devolva também o resumo da história até o fim deste lote, juntando o resumo anterior e os trechos novos, com até ${RESUMO_ACUMULADO_MAXIMO} caracteres. ` +
      'Não escreva as cenas agora.',
    seguir_documento
      ? 'Mantenha os fatos do documento: não invente fatos nem personagens que não estão nele.'
      : 'Use o documento como base: pode adaptar e resumir, mantendo os acontecimentos principais; personagens novos só se a adaptação pedir.',
    '',
    'Responda SOMENTE com JSON válido (sem markdown, sem comentários), neste formato:',
    '{"ok": true, "resumo": "Resumo da história até aqui.", ' +
      '"personagens": [{"nome": "Ana", "descricao_visual": "Mulher de uns 30 anos, pele clara, cabelo castanho longo, vestido verde", "descricao_visual_en": "Woman around 30, fair skin, long brown hair, green dress", "genero": "feminino", "faixa_etaria": "adulto"}], ' +
      `"episodios": [{"numero": ${numeros[0] ?? 1}, "titulo": "Título do episódio", "resumo": "O que acontece no trecho."}]}`,
    '',
    `Regras: "resumo" com pelo menos 1 caractere; "episodios" com EXATAMENTE ${numeros.length === 1 ? '1 item' : `${numeros.length} itens`}, ` +
      `com "numero" igual a ${lista}, nessa ordem, cada um com "titulo" e "resumo" (strings ≥ 1 caractere); ` +
      REGRA_ELENCO_LOTE,
  )
  const ajuste = instrucao?.trim() ?? ''
  if (ajuste !== '') linhas.push(`Ajuste pedido pelo usuário: ${ajuste}`)
  linhas.push(...lembrete_idioma(entrada_formato))
  return linhas.join('\n')
}

export function ler_documento_historia(banco: DatabaseSync, projeto_id: string): string | null {
  const linha = banco.prepare('SELECT documento_historia FROM projetos WHERE id = ?').get(projeto_id) as
    | { documento_historia?: string | null }
    | undefined
  const valor = linha?.documento_historia
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null
}

// documento-por-paginas · D6: páginas do intervalo do projeto; sem páginas gravadas, uma só com o texto.
export function ler_paginas_do_recorte(banco: DatabaseSync, projeto_id: string, documento: string): PaginaDocumento[] {
  const intervalo = banco
    .prepare('SELECT documento_pagina_inicio AS inicio, documento_pagina_fim AS fim FROM projetos WHERE id = ?')
    .get(projeto_id) as { inicio: number | null; fim: number | null } | undefined
  const paginas = banco
    .prepare(
      'SELECT numero, rotulo, texto FROM documento_paginas WHERE projeto_id = ? AND numero BETWEEN ? AND ? ORDER BY numero',
    )
    .all(projeto_id, intervalo?.inicio ?? 1, intervalo?.fim ?? Number.MAX_SAFE_INTEGER) as unknown as PaginaDocumento[]
  return paginas.length > 0 ? paginas : [{ numero: 1, rotulo: null, texto: documento }]
}

// 1.6 · D7: valida a resposta de um lote (esquema + exatamente os números pedidos).
function validar_lote(json: unknown, numeros: number[]): { valor: LoteDocumentoOllama } | { erros: string[] } {
  const r = validar<LoteDocumentoOllama>(esquema_lote_documento, json)
  if (!r.valido) return { erros: r.problemas.map((p) => `campo "${p.campo}" inválido`) }
  const devolvidos = r.valor.episodios.map((e) => e.numero)
  if (devolvidos.length !== numeros.length || devolvidos.some((n, i) => n !== numeros[i])) {
    return { erros: [`"episodios" deve ter exatamente os números ${numeros.join(', ')} (veio ${devolvidos.join(', ')})`] }
  }
  return { valor: r.valor }
}

// 1.6 · D7 e D8: confere o teto, lê o documento lote a lote e devolve resumo final, personagens e
// episódios. Nada é gravado aqui; recusa na validação leva a UMA nova tentativa com os erros no prompt.
async function ler_documento_em_lotes(
  chat: FuncaoChatOllama,
  modelo: string,
  projeto: Pick<Projeto, 'titulo' | 'descricao'>,
  cadastrados: Personagem[],
  partes: ParteDocumento[],
  seguir_documento: boolean,
  deps: DepsEnredo,
  entrada_formato?: EntradaFormato,
): Promise<{
  resumo: string
  personagens: LoteDocumentoOllama['personagens']
  episodios: EpisodioPlano[]
}> {
  if (partes.length > EPISODIOS_MAXIMO_DOCUMENTO) {
    throw new ErroOperacional(
      `O recorte do documento daria ${partes.length} episódios, e o máximo é ${EPISODIOS_MAXIMO_DOCUMENTO}.`,
      'Escolha um intervalo de páginas menor ou aumente os minutos por episódio.',
    )
  }
  const lotes = dividir_em_lotes(partes)
  const devolvidos: LoteDocumentoOllama['personagens'] = []
  const episodios: EpisodioPlano[] = []
  let resumo = ''
  for (let k = 0; k < lotes.length; k++) {
    deps.reportar?.(10 + Math.round((80 * k) / lotes.length), `Lendo o documento: parte ${k + 1} de ${lotes.length}`)
    const numeros = lotes[k].map((i) => i + 1)
    const conhecidos = new Set(cadastrados.map((p) => chave_nome(p.nome)))
    const elenco = [
      ...cadastrados,
      ...devolvidos.filter((p) => !conhecidos.has(chave_nome(p.nome))),
    ].map((p) => ({ nome: p.nome, descricao_visual: p.descricao_visual }))
    const prompt = montar_prompt_lote_documento(
      projeto, elenco, resumo, lotes[k].map((i) => ({ numero: i + 1, texto: partes[i].texto })), seguir_documento,
      deps.instrucao, entrada_formato,
    )
    let validacao = validar_lote(await chamar_ollama_json(chat, pedido_das_fases(modelo, prompt), deps.signal), numeros)
    if ('erros' in validacao) {
      const prompt_novo = `${prompt}\n\nA resposta anterior foi recusada por: ${validacao.erros.join('; ')}. ` +
        'Corrija e devolva o JSON completo.'
      validacao = validar_lote(await chamar_ollama_json(chat, pedido_das_fases(modelo, prompt_novo), deps.signal), numeros)
      if ('erros' in validacao) {
        throw new ErroOperacional(
          `Resposta do Ollama não passou na validação na parte ${k + 1} de ${lotes.length} do documento (${validacao.erros.join('; ')}).`,
          'Gere o enredo de novo ou use um modelo maior, que siga o formato e os números de episódio pedidos.',
        )
      }
    }
    const lote = validacao.valor
    resumo = lote.resumo.slice(0, RESUMO_ACUMULADO_MAXIMO).trim()
    devolvidos.push(...lote.personagens)
    for (const e of lote.episodios) episodios.push({ numero: e.numero, titulo: e.titulo, resumo: e.resumo })
  }
  return { resumo, personagens: devolvidos, episodios }
}

// resumo-fiel-documento · 3.2 · D5/D6/D7/D9 · Modo resumo: divide os fatos marcados depois do último
// travado, pede título e resumo de cada episódio e grava blocos de fatos `[p. N]`, páginas e texto_fonte.
// Episódios com cenas (até k), as cenas, o enredo e a aprovação do plano só mudam quando k = 0.
async function gerar_plano_resumo(
  banco: DatabaseSync,
  projeto: Projeto,
  documento: string,
  todas_fichas: Personagem[],
  modelo: string,
  chat: FuncaoChatOllama,
  deps: DepsEnredo,
): Promise<ResultadoPlano> {
  const projeto_id = projeto.id
  const personagens = so_personagens(todas_fichas)
  const k = ultimo_episodio_com_cenas(banco, projeto_id)
  const fatos = listar_fatos(banco, projeto_id)
  const limite = fatos.filter((f) => f.travado).reduce((m, f) => Math.max(m, f.ordem), 0)
  const a_distribuir = fatos.filter((f) => f.selecionado && !f.travado && f.ordem > limite)
  if (a_distribuir.length === 0) {
    throw new ErroOperacional(
      'Não há fatos marcados para gerar os episódios.',
      'Extraia os fatos na aba Plano e marque pelo menos um.',
      409,
    )
  }
  const grupos = dividir_fatos_em_episodios(a_distribuir, estimar(banco, projeto_id).fatos_por_episodio)
  if (k + grupos.length > EPISODIOS_MAXIMO_DOCUMENTO) {
    throw new ErroOperacional(
      `Os fatos marcados dariam ${k + grupos.length} episódios, e o máximo é ${EPISODIOS_MAXIMO_DOCUMENTO}.`,
      'Desmarque fatos ou aumente os minutos por episódio.',
    )
  }
  const linha_do = (f: Fato): string => `[p. ${f.pagina}] ${f.texto}`
  const novos = grupos.map((blocos, i) => ({ numero: k + i + 1, blocos, fatos: blocos.flat() }))
  const planejado = await planejar_episodios_dos_fatos(
    chat, modelo, { titulo: projeto.titulo, descricao: projeto.descricao }, personagens,
    novos.map((e) => ({ numero: e.numero, fatos: e.fatos.map(linha_do) })), deps,
    k > 0 ? (projeto.enredo ?? '') : '',
  )
  const plano = planejar_cast(personagens, { personagens: planejado.personagens, cenas: [] })
  const vozes = ler_vozes_elenco(banco, plano, projeto.canal_id, projeto.id)
  const paginas = ler_paginas_do_recorte(banco, projeto_id, documento)
  const por_numero = new Map(planejado.episodios.map((e) => [e.numero, e]))

  abortar_se_cancelado(deps.signal)
  banco.exec('BEGIN')
  try {
    gravar_cast(banco, projeto_id, todas_fichas, plano, vozes, projeto.voz_narrador)
    if (k === 0) {
      banco.prepare('DELETE FROM episodios WHERE projeto_id = ?').run(projeto_id)
      banco.prepare('DELETE FROM cenas WHERE projeto_id = ?').run(projeto_id)
      banco
        .prepare('UPDATE projetos SET enredo = ?, num_cenas = 0, atualizado_em = ?, plano_aprovado_em = NULL WHERE id = ?')
        .run(planejado.enredo, Date.now(), projeto_id)
    } else {
      banco.prepare('DELETE FROM episodios WHERE projeto_id = ? AND numero > ?').run(projeto_id, k)
    }
    redistribuir_fatos(banco, projeto_id, k, novos.map((e) => ({ numero: e.numero, ids: e.fatos.map((f) => f.id) })))
    const insert_ep = banco.prepare(
      'INSERT INTO episodios (projeto_id, numero, titulo, resumo, texto_fonte, blocos, pagina_inicio, pagina_fim) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    for (const e of novos) {
      const p = por_numero.get(e.numero)!
      const intervalo = paginas_dos_fatos(e.fatos)!
      insert_ep.run(
        projeto_id, e.numero, p.titulo, p.resumo, texto_das_paginas(paginas, intervalo.inicio, intervalo.fim),
        JSON.stringify(e.blocos.map((b) => b.map(linha_do).join('\n'))), intervalo.inicio, intervalo.fim,
      )
    }
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }
  return { enredo: k === 0 ? planejado.enredo : (projeto.enredo ?? planejado.enredo), episodios: planejado.episodios }
}

// Fase 1: chama o Ollama, valida com `esquema_plano` e, numa transação, grava o enredo, substitui
// os episódios, apaga TODAS as cenas, zera `num_cenas` e sincroniza o cast (só adição, como hoje).
// Resposta inválida lança ErroOperacional sem alterar nada.
export async function gerar_plano(
  banco: DatabaseSync,
  projeto_id: string,
  deps: DepsEnredo = {},
): Promise<ResultadoPlano> {
  const chat: FuncaoChatOllama = deps.chat ?? ((pedido, signal) => chat_ollama(pedido, undefined, signal))
  const signal = deps.signal
  const projeto = obter_projeto(banco, projeto_id)
  if (!projeto) {
    throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.')
  }
  // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
  const modelo = modelo_do_sistema(banco)

  const todas_fichas = listar_personagens(banco, projeto_id)
  const personagens = so_personagens(todas_fichas)
  const duracao_min = ler_duracao_min(banco, projeto_id)
  // 4.6 · D6: com documento, o servidor divide o texto e o número de episódios é fixo.
  const documento = ler_documento_historia(banco, projeto_id)
  // resumo-fiel-documento · 3.2 · D5/D6: no modo resumo os episódios saem dos fatos marcados.
  if (documento !== null && projeto.modo_documento === 'resumo') {
    return gerar_plano_resumo(banco, projeto, documento, todas_fichas, modelo, chat, deps)
  }
  const partes: ParteDocumento[] | null = documento !== null
    ? dividir_paginas_em_partes(ler_paginas_do_recorte(banco, projeto_id, documento), duracao_min)
    : null
  const dados_projeto = { titulo: projeto.titulo, descricao: projeto.descricao }

  let enredo_final: string
  let plano: PlanoCast
  let fichas: FichasPlano = { objetos: [], cenarios: [] }
  let episodios: EpisodioPlano[]
  let blocos_de: (i: number) => string[]
  if (partes !== null) {
    // 1.6 · D7 e D8: leitura do documento em lotes, com o resumo acumulado levado de um lote ao outro.
    const lido = await ler_documento_em_lotes(
      chat, modelo, dados_projeto, personagens, partes, projeto.modo_documento !== 'inspiracao', deps,
      ler_entrada_formato(banco, projeto, true),
    )
    enredo_final = lido.resumo
    episodios = lido.episodios
    plano = planejar_cast(personagens, { personagens: lido.personagens, cenas: [] })
    blocos_de = (i) => dividir_em_blocos(partes[i].texto)
  } else {
    const prompt_plano = montar_prompt_plano(dados_projeto, personagens, duracao_min, deps.instrucao, ler_entrada_formato(banco, projeto, false))
    let resultado = validar<PlanoOllama>(esquema_plano, await chamar_ollama_json(chat, pedido_das_fases(modelo, prompt_plano), signal))
    if (!resultado.valido) {
      // Uma única nova tentativa, com os campos e as mensagens do zod acrescentados ao pedido.
      const erros = resultado.problemas.map((p) => `campo "${p.campo}": ${p.mensagem}`).join('; ')
      const prompt_novo = `${prompt_plano}\n\nA resposta anterior foi recusada por: ${erros}. Corrija e devolva o JSON completo.`
      resultado = validar<PlanoOllama>(esquema_plano, await chamar_ollama_json(chat, pedido_das_fases(modelo, prompt_novo), signal))
    }
    if (!resultado.valido) {
      const campos = resultado.problemas.map((p) => `"${p.campo}"`).join(', ')
      throw new ErroOperacional(
        `Resposta do Ollama não passou na validação (campos: ${campos}).`,
        `Verifique que o JSON tem "ok": true, "enredo" (string) e "episodios" (array de 1 a ${EPISODIOS_MAXIMO} itens com "titulo", "resumo" e "momentos" (2 a 8 strings)).`,
      )
    }
    const plano_ollama = resultado.valor
    enredo_final = plano_ollama.enredo
    plano = planejar_cast(personagens, { personagens: plano_ollama.personagens, cenas: [] })
    fichas = { objetos: plano_ollama.objetos, cenarios: plano_ollama.cenarios }
    episodios = plano_ollama.episodios.map((e, i) => ({ numero: i + 1, titulo: e.titulo.trim(), resumo: e.resumo.trim() }))
    // 4.9 · D9: sem documento, os blocos de cada episódio são os momentos.
    blocos_de = (i) => (plano_ollama.episodios[i].momentos ?? []).map((m) => m.trim())
  }
  const vozes = ler_vozes_elenco(banco, plano, projeto.canal_id, projeto.id)

  const agora = Date.now()
  abortar_se_cancelado(signal)
  banco.exec('BEGIN')
  try {
    gravar_cast(banco, projeto_id, todas_fichas, plano, vozes, projeto.voz_narrador, fichas)
    banco.prepare('DELETE FROM episodios WHERE projeto_id = ?').run(projeto_id)
    const insert_ep = banco.prepare(
      'INSERT INTO episodios (projeto_id, numero, titulo, resumo, texto_fonte, blocos, pagina_inicio, pagina_fim) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    for (const e of episodios) {
      const i = e.numero - 1
      insert_ep.run(
        projeto_id, e.numero, e.titulo, e.resumo, partes?.[i].texto ?? null, JSON.stringify(blocos_de(i)),
        partes?.[i].pagina_inicio ?? null, partes?.[i].pagina_fim ?? null,
      )
    }
    banco.prepare('DELETE FROM cenas WHERE projeto_id = ?').run(projeto_id)
    banco
      .prepare('UPDATE projetos SET enredo = ?, num_cenas = 0, atualizado_em = ? WHERE id = ?')
      .run(enredo_final, agora, projeto_id)
    banco.prepare('UPDATE projetos SET plano_aprovado_em = NULL WHERE id = ?').run(projeto_id)
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }

  return { enredo: enredo_final, episodios }
}

// ── episodios-e-documento · 4.3 · Fase 2: cenas de um episódio (D2, D3) ────────────────────────

export interface ResultadoEpisodio {
  cenas: number
  // Existe o episódio n+1 no plano (informativo: ninguém o enfileira sozinho).
  proximo: boolean
}

// 4.10 · D9: resultado de um bloco; `proximo` é o bloco seguinte do mesmo episódio ou null depois
// do último bloco (nunca aponta para o episódio n+1: cada episódio é enfileirado à parte).
export interface ResultadoBloco {
  cenas: number
  proximo: { episodio: number; bloco: number } | null
}

interface EpisodioLinha {
  numero: number
  titulo: string
  resumo: string
  // 4.6 · D6: trecho do documento deste episódio (null sem documento).
  texto_fonte?: string | null
  // 4.9 · D9: JSON com os blocos (momentos ou trechos); null em projetos antigos.
  blocos?: string | null
}

export function ler_episodio(banco: DatabaseSync, projeto_id: string, n: number): EpisodioLinha | undefined {
  return banco
    .prepare('SELECT numero, titulo, resumo, texto_fonte, blocos FROM episodios WHERE projeto_id = ? AND numero = ?')
    .get(projeto_id, n) as EpisodioLinha | undefined
}

// 4.10 · D9: blocos do episódio; sem `blocos` (ou JSON inválido) é 1 bloco: o trecho inteiro do
// documento ou, sem documento, o resumo.
export function blocos_do_episodio(episodio: Pick<EpisodioLinha, 'resumo' | 'texto_fonte' | 'blocos'>): string[] {
  try {
    const lista = JSON.parse(episodio.blocos ?? 'null') as unknown
    if (Array.isArray(lista)) {
      const blocos = lista.filter((b): b is string => typeof b === 'string' && b.trim() !== '')
      if (blocos.length > 0) return blocos
    }
  } catch { /* JSON inválido: 1 bloco */ }
  return [episodio.texto_fonte?.trim() ? episodio.texto_fonte : episodio.resumo]
}

// 4.10 · D9: duração alvo e limite (s) de cada bloco do episódio.
export function duracao_do_bloco(duracao_min: number, num_blocos: number): { alvo_s: number; limite_s: number } {
  return {
    alvo_s: Math.round((duracao_min * 60) / num_blocos),
    limite_s: Math.floor(((duracao_min + 1) * 60) / num_blocos),
  }
}

export interface CenaEscrita { ordem: number; descricao: string; falante: string; texto_fala: string }

// roteiro-e-objetos · D3: limite do trecho de cenas já escritas no prompt do bloco.
export const LIMITE_CENAS_ESCRITAS = 6000

// Uma linha por cena: `N. descrição — falante: "fala"` (sem fala, só a descrição). Das mais recentes
// para trás até LIMITE_CENAS_ESCRITAS caracteres, mostradas em ordem crescente; a última cena escrita
// fica sempre inteira.
export function trecho_cenas_escritas(cenas: CenaEscrita[]): string {
  const linha = (c: CenaEscrita): string => {
    const fala = c.texto_fala.trim()
    return fala ? `${c.ordem}. ${c.descricao} — ${c.falante}: "${fala}"` : `${c.ordem}. ${c.descricao}`
  }
  const escolhidas: string[] = []
  let total = 0
  for (let i = cenas.length - 1; i >= 0; i--) {
    const l = linha(cenas[i])
    const custo = l.length + (escolhidas.length > 0 ? 1 : 0)
    if (escolhidas.length > 0 && total + custo > LIMITE_CENAS_ESCRITAS) break
    escolhidas.push(l)
    total += custo
  }
  return escolhidas.reverse().join('\n')
}

export interface ContextoBloco {
  // 1-based, e o total de blocos do episódio.
  numero: number
  total: number
  // Momento (sem documento) ou trecho do documento do bloco.
  texto: string
  com_documento: boolean
  // Últimas falas gravadas antes deste bloco (continuidade), em ordem.
  falas_recentes: Array<{ falante: string; texto_fala: string }>
  // roteiro-e-objetos · D3: todos os momentos (ou trechos) do episódio, na ordem, e as cenas já
  // gravadas neste episódio, em ordem. Ausentes (chamadas antigas) valem como listas vazias.
  momentos?: string[]
  cenas_escritas?: CenaEscrita[]
  alvo_s: number
  limite_s: number
  // resumo-fiel-documento · 3.4 · D8: no modo resumo, `texto` traz os fatos do bloco (`[p. N] ...`)
  // e `fonte` o texto das páginas desses fatos, só para consulta (não é narrado por inteiro).
  fonte?: string
}

// Prompt pt-BR da fase 2 por bloco (função pura): enredo, resumo do episódio n, o anterior como
// contexto, cast, o momento (ou trecho) do bloco, as últimas falas e a duração do bloco.
export function montar_prompt_bloco(
  projeto: Pick<Projeto, 'titulo' | 'descricao' | 'enredo'> & Partial<Pick<Projeto, 'modo_video'>>,
  fichas: Personagem[],
  episodio: EpisodioLinha,
  anterior: EpisodioLinha | undefined,
  bloco: ContextoBloco,
  teto_cenas: number = TETO_CENAS_PADRAO,
  seguir_documento: boolean = true,
  memoria: string = '',
  entrada_formato?: EntradaFormato,
  pacote?: PacoteDoBloco,
): string {
  const personagens = so_personagens(fichas)
  const ficha_do_tipo = (tipo: TipoFicha, vazio: string): string => {
    const lista = fichas.filter((f) => f.tipo === tipo)
    return lista.length > 0 ? lista.map((p) => (p.descricao_visual.trim() ? `${p.nome} — ${p.descricao_visual}` : p.nome)).join('; ') : vazio
  }
  const cast = ficha_do_tipo('personagem', '(nenhum personagem)')
  const falantes = personagens.length > 0
    ? `"narrador" ou um dos personagens do projeto (${personagens.map((p) => p.nome).join(', ')}), ou o nome de um personagem novo`
    : '"narrador" ou o nome de um personagem novo'
  const linhas = [
    'Você é um roteirista de vídeos. Escreva as cenas de um episódio da história, uma parte por vez.',
    '',
    `Projeto: "${projeto.titulo}"`,
    `Descrição: ${projeto.descricao || '(não fornecida)'}`,
    `Enredo da história: ${projeto.enredo || '(não fornecido)'}`,
    `Personagens: ${cast}`,
    `Objetos já cadastrados: ${ficha_do_tipo('objeto', '(nenhum)')}`,
    `Cenários já cadastrados: ${ficha_do_tipo('cenario', '(nenhum)')}`,
  ]
  if (anterior) {
    linhas.push(`Episódio anterior (${anterior.numero}, "${anterior.titulo}"), só como contexto: ${anterior.resumo}`)
  }
  linhas.push(`Episódio ${episodio.numero} ("${episodio.titulo}"): ${episodio.resumo}`)
  if (entrada_formato) {
    linhas.push('', bloco_da_entrada(entrada_formato, { fase: 'bloco', primeiro: bloco.numero === 1, ultimo: bloco.numero === bloco.total }))
  }
  // pacote-publicacao · 3.4 · D6: título e promessa do pacote aprovado, logo depois do formato.
  if (pacote) {
    const promessa_s = entrada_formato?.formato.dados.forma.promessa_s ?? 15
    linhas.push('', bloco_pacote(pacote, { primeiro: bloco.numero === 1, ultimo: bloco.numero === bloco.total }, promessa_s))
  }
  // episodio-concluido-e-continuacao 1.6 · D5: memória dos episódios concluídos antes deste.
  if (memoria.trim() !== '') {
    linhas.push('', 'Memória da história (o que já aconteceu nos episódios anteriores):', memoria)
  }
  const momentos = bloco.momentos ?? []
  if (momentos.length > 0) {
    linhas.push(
      '',
      bloco.com_documento ? 'Partes do episódio (trechos resumidos do documento):' : 'Partes do episódio:',
      ...momentos.map((m, i) => {
        const texto = bloco.com_documento && m.length > 150 ? `${m.slice(0, 150).trimEnd()}…` : m
        return `${i + 1}. ${texto}${i + 1 === bloco.numero ? ' ← esta parte' : ''}`
      }),
      'As partes seguintes serão escritas depois: não conte o que acontece nelas.',
    )
  }
  const cenas_escritas = bloco.cenas_escritas ?? []
  if (cenas_escritas.length > 0) {
    linhas.push(
      '',
      'Cenas já escritas neste episódio (não repita estes acontecimentos):',
      trecho_cenas_escritas(cenas_escritas),
    )
  }
  if (cenas_escritas.length === 0 && bloco.falas_recentes.length > 0) {
    linhas.push(
      '',
      'Últimas falas já escritas (continue a partir delas, sem repeti-las):',
      ...bloco.falas_recentes.map((f) => `- ${f.falante}: "${f.texto_fala}"`),
    )
  }
  if (bloco.com_documento && bloco.fonte !== undefined) {
    linhas.push(
      '',
      `Escreva agora a parte ${bloco.numero} de ${bloco.total} do episódio ${episodio.numero}.`,
      '=== FATOS DESTA PARTE (página do documento entre colchetes) ===',
      bloco.texto,
      '=== FIM DOS FATOS ===',
      '',
      'Reconte esses fatos com outras palavras, na ordem em que aparecem, como fala do "narrador" ' +
        '(diálogos curtos podem ir para o personagem que fala). Cada fato entra em pelo menos uma cena. ' +
        'Não acrescente nomes, números, datas nem acontecimentos que não estejam no trecho-fonte abaixo.',
      '',
      '=== TRECHO-FONTE (só para consulta) ===',
      bloco.fonte,
      '=== FIM DO TRECHO-FONTE ===',
      '',
      'Não narre o trecho-fonte por inteiro: ele serve só para conferir nomes, números e detalhes e não inventar nada. ' +
        'Narre apenas os fatos listados acima. Com documento, "texto_fala" vazio não é permitido.',
    )
  } else if (bloco.com_documento) {
    // 4.6 · D6: com documento, as cenas saem do trecho do bloco, fiéis ao texto.
    linhas.push(
      '',
      `Escreva agora a parte ${bloco.numero} de ${bloco.total} do episódio ${episodio.numero}.`,
      '=== TRECHO DO DOCUMENTO DESTA PARTE ===',
      bloco.texto,
      '=== FIM DO TRECHO ===',
      '',
      seguir_documento
        ? 'Segmente esse texto em cenas, na ordem em que os fatos aparecem. Use as falas do próprio texto: ' +
          'a narração vai para o falante "narrador" e os diálogos para o personagem que fala. ' +
          'Não invente fatos nem personagens que não estão no trecho. ' +
          'Nenhuma frase do trecho fica de fora: cada frase de narração entra, com as palavras do texto, ' +
          'no "texto_fala" de uma cena do narrador; com documento, "texto_fala" vazio não é permitido.'
        : 'Segmente esse texto em cenas, na ordem em que os fatos aparecem. Use as falas do próprio texto: ' +
          'a narração vai para o falante "narrador" e os diálogos para o personagem que fala. ' +
          'Use o trecho como base: pode adaptar, resumir e criar cenas e falas, mantendo os acontecimentos principais. ' +
          'Com documento, "texto_fala" vazio não é permitido.',
    )
  } else {
    linhas.push('', `Escreva agora a parte ${bloco.numero} de ${bloco.total} do episódio ${episodio.numero}: ${bloco.texto}`)
  }
  linhas.push(
    '',
    `Decida quantas cenas esta parte precisa, no máximo ${teto_cenas} cenas, e a duração de cada uma, ` +
      `cerca de ${bloco.alvo_s} s no total (soma de duracao_s ≤ ${bloco.limite_s}).`,
    '',
    'Responda SOMENTE com JSON válido (sem markdown, sem comentários), neste formato:',
    `{"ok": true, "personagens": [{"nome": "Rosa", "descricao_visual": "Mulher de uns 30 anos, pele clara, cabelo castanho longo, vestido verde", "descricao_visual_en": "Woman around 30, fair skin, long brown hair, green dress", "genero": "feminino", "faixa_etaria": "adulto"}], "objetos": [{"nome": "Ovo do dragão", "descricao_visual": "Ovo verde com manchas douradas", "descricao_visual_en": "Green egg with golden spots"}], "cenarios": [{"nome": "Praia do farol", "descricao_visual": "Praia de areia clara com um farol ao fundo", "descricao_visual_en": "Pale sand beach with a lighthouse in the background"}], "cenas": ${EXEMPLO_CENAS_BLOCO}}`,
    '',
    `Regras: "cenas" com 1 a ${teto_cenas} itens; ` + regras_cena(falantes, faixa_duracao(projeto.modo_video ?? 'ken_burns')) +
      regra_fala_episodio(entrada_formato?.formato.dados.forma.ppm ?? PPM_PADRAO, faixa_duracao(projeto.modo_video ?? 'ken_burns').max) + ' ' + REGRA_ELENCO_BLOCO,
    '',
    REGRA_OBJETOS,
  )
  linhas.push(...lembrete_idioma(entrada_formato))
  return linhas.join('\n')
}

// formatos · 3.3 · D6: o ritmo da voz vem do `ppm` do formato da série. Uma cena de `d` segundos comporta
// `round(ppm / 60 × d)` palavras; fala acima disso (para a maior duração da faixa) vira cenas seguidas.
const PPM_PADRAO = 150
export function max_palavras_fala(ppm: number, duracao_s: number): number {
  return Math.max(1, Math.round((ppm / 60) * duracao_s))
}
function contar_palavras(texto: string): number {
  return texto.trim().split(/\s+/).filter(Boolean).length
}
function regra_fala_episodio(ppm: number, maximo_s: number): string {
  return `cada texto_fala com no máximo ${max_palavras_fala(ppm, maximo_s)} palavras para uma cena de ${maximo_s} s ` +
    `(${ppm} palavras por minuto: ${max_palavras_fala(ppm, 1)} palavras a cada segundo da cena); ` +
    'uma fala maior deve virar cenas seguidas com o mesmo falante; cenas sem fala usam texto_fala vazio.'
}
// Fase 2 · cada cena diz quem aparece; "personagens" só traz os novos.
const EXEMPLO_CENAS_BLOCO =
  '[{"ordem": 1, "descricao": "Descrição da cena 1", "prompt_visual": "young woman walking on a beach, golden hour, wide shot", ' +
  '"prompt_visual_pt": "jovem caminhando numa praia, hora dourada, plano aberto", ' +
  '"prompt_movimento": "waves roll in, slow camera pan right", "prompt_movimento_pt": "ondas chegando, câmera girando devagar para a direita", ' +
  '"texto_fala": "Fala curta da cena.", "falante": "narrador", "presentes": ["Rosa"], "cenario": "Praia do farol", "duracao_s": 5}]'
const REGRA_ELENCO_BLOCO =
  'Cada cena traz "presentes" (lista com os nomes dos personagens e dos objetos que aparecem nela: até 4 personagens e 2 objetos) ' +
  'e "cenario" (o nome do lugar onde ela acontece, um cenário já cadastrado ou novo; omita se não houver lugar definido). ' +
  '"objetos" e "cenarios" listam só os objetos e lugares NOVOS (que ainda não estão cadastrados; reuse os nomes já cadastrados), cada um com "nome", ' +
  '"descricao_visual" (aparência, em português) e "descricao_visual_en" (a mesma descrição em inglês); sem novos, use []. ' +
  '"personagens" lista só os personagens NOVOS (que não estão no projeto), cada um com "descricao_visual" ' +
  '(descrição física curta, em português), "descricao_visual_en" (a mesma descrição em inglês), "genero" ("feminino", "masculino" ou null) e "faixa_etaria" ("crianca", "adulto" ou "idoso"); sem novos, use []. ' +
  REGRA_APARENCIA
// Campos de `esquema_cena`: o resto é descartado na normalização.
const CAMPOS_CENA = ['ordem', 'descricao', 'texto_fala', 'falante', 'duracao_s', 'prompt_visual', 'prompt_visual_pt', 'prompt_movimento', 'prompt_movimento_pt', 'presentes', 'cenario', 'variacao']
const MAX_PRESENTES = 6

function limpar_parte(t: string): string {
  return t.replace(/^[\s—–-]+/, '').trim()
}

// Posições de corte (índice do início da 2ª parte) logo após um dos separadores, e o separador com
// espaço seguinte. Escolhe a mais perto do meio, com as duas partes não vazias.
function corte_mais_perto_do_meio(texto: string, separadores: string[]): number {
  const meio = texto.length / 2
  let melhor = -1
  for (const sep of separadores) {
    let i = texto.indexOf(sep)
    while (i !== -1) {
      const pos = i + sep.length
      if (texto.slice(0, pos).trim() && texto.slice(pos).trim() && (melhor === -1 || Math.abs(pos - meio) < Math.abs(melhor - meio))) {
        melhor = pos
      }
      i = texto.indexOf(sep, i + 1)
    }
  }
  return melhor
}

// 4.7 · D3 · Função pura: divide a fala em partes de até `max` palavras, cortando no fim de frase,
// senão em ";", senão em ",", senão no espaço, sempre o mais perto do meio; recursiva.
export function dividir_fala(texto: string, max: number): string[] {
  const t = texto.trim()
  if (contar_palavras(t) <= max) return [t]
  const niveis = [['. ', '! ', '? ', '… '], ['; '], [', '], [' ']]
  for (const nivel of niveis) {
    const pos = corte_mais_perto_do_meio(t, nivel)
    if (pos === -1) continue
    const partes = [limpar_parte(t.slice(0, pos)), limpar_parte(t.slice(pos))].filter((p) => p.length > 0)
    if (partes.length < 2) continue
    return partes.flatMap((p) => dividir_fala(p, max))
  }
  return [t]
}

// Piso da duração: tempo da fala no ritmo do formato (arredondado para cima) mais 1 s de folga.
function duracao_da_fala(fala: string, maximo = 6, ppm = PPM_PADRAO): number {
  return Math.min(maximo, Math.max(3, Math.ceil((contar_palavras(fala) * 60) / ppm) + 1))
}

function normalizar_cena_episodio(item: unknown, maximo = 6, ppm = PPM_PADRAO): unknown {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item
  const origem = item as Record<string, unknown>
  const cena: Record<string, unknown> = {}
  for (const campo of CAMPOS_CENA) if (campo in origem) cena[campo] = origem[campo]
  if (cena.texto_fala === undefined || cena.texto_fala === null) cena.texto_fala = ''
  if (cena.presentes === null) delete cena.presentes
  if (cena.cenario === null || (typeof cena.cenario === 'string' && cena.cenario.trim() === '')) delete cena.cenario
  if (Array.isArray(cena.presentes)) cena.presentes = cena.presentes.slice(0, MAX_PRESENTES)
  const fala = typeof cena.texto_fala === 'string' ? cena.texto_fala.trim() : ''
  const bruta = cena.duracao_s
  const numero = typeof bruta === 'number'
    ? bruta
    : typeof bruta === 'string' && bruta.trim() !== '' ? Number(bruta) : Number.NaN
  if (Number.isFinite(numero)) {
    let duracao = Math.round(numero)
    if (fala.length > 0) duracao = Math.max(duracao, Math.ceil((contar_palavras(fala) * 60) / ppm) + 1)
    cena.duracao_s = Math.min(maximo, Math.max(3, duracao))
  }
  return cena
}

// Cena com fala acima do máximo de palavras da maior duração vira cenas seguidas (mesmos descricao, prompt_visual e falante).
function dividir_cena_episodio(cena: unknown, maximo_fala = 6, ppm = PPM_PADRAO): unknown[] {
  if (!cena || typeof cena !== 'object') return [cena]
  const c = cena as Record<string, unknown>
  const limite = max_palavras_fala(ppm, maximo_fala)
  if (typeof c.texto_fala !== 'string' || contar_palavras(c.texto_fala) <= limite) return [cena]
  const partes = dividir_fala(c.texto_fala, limite)
  if (partes.length < 2) return [cena]
  return partes.map((parte, i) => ({ ...c, texto_fala: parte, duracao_s: duracao_da_fala(parte, maximo_fala, ppm), variacao: i }))
}

// 4.7 · Função pura, roda antes do zod: descarta campos desconhecidos de cada cena; `texto_fala`
// ausente ou null vira ''; `duracao_s` numérica (ou string numérica) é arredondada, nunca abaixo do
// tempo da fala no ritmo do formato (ppm) + 1 s, e limitada a [3, 6]; fala longa é dividida e as `ordem` ficam consecutivas.
export function normalizar_resposta_episodio(bruto: unknown, maximo = 6, maximo_fala = maximo, ppm = PPM_PADRAO): unknown {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return bruto
  const obj = bruto as Record<string, unknown>
  if (!Array.isArray(obj.cenas)) return bruto
  const cenas = obj.cenas.map((c) => normalizar_cena_episodio(c, maximo, ppm)).flatMap((c) => dividir_cena_episodio(c, maximo_fala, ppm))
  const dividiu = cenas.length !== obj.cenas.length
  return {
    ...obj,
    cenas: dividiu
      ? cenas.map((c, i) => (c && typeof c === 'object' ? { ...(c as object), ordem: i + 1 } : c))
      : cenas,
  }
}

// 7.2 · O modelo acrescenta cenas visuais e o episódio passa um pouco do limite. Antes de recusar,
// tira 1 s por vez da cena mais longa: primeiro das sem fala (até 3 s), depois das faladas (até o
// tempo da fala). Função pura; se nem os mínimos cabem, devolve os mínimos e a validação recusa.
export function encaixar_duracoes<T extends { texto_fala: string; duracao_s: number }>(cenas: T[], limite_s: number, maximo = 6, ppm = PPM_PADRAO): T[] {
  const r = cenas.map((c) => ({ ...c }))
  const minimo = (c: T) => (c.texto_fala.trim() ? duracao_da_fala(c.texto_fala.trim(), maximo, ppm) : 3)
  let excesso = r.reduce((s, c) => s + c.duracao_s, 0) - limite_s
  while (excesso > 0) {
    const folga = (c: T) => c.duracao_s - minimo(c)
    const sem_fala = r.filter((c) => !c.texto_fala.trim() && folga(c) > 0)
    const candidatas = sem_fala.length > 0 ? sem_fala : r.filter((c) => folga(c) > 0)
    if (candidatas.length === 0) break
    const alvo = candidatas.reduce((a, b) => (b.duracao_s > a.duracao_s ? b : a))
    alvo.duracao_s -= 1
    excesso -= 1
  }
  return r
}

// 4.10 · D9: o episódio curto tem as cenas alongadas 1 s por vez a partir da mais curta, até 6 s
// cada ou até a soma chegar a `minimo_s`. Função pura; se nem assim chega, devolve o que deu.
export function alongar_duracoes<T extends { duracao_s: number }>(cenas: T[], minimo_s: number): T[] {
  const r = cenas.map((c) => ({ ...c }))
  let falta = minimo_s - r.reduce((s, c) => s + c.duracao_s, 0)
  while (falta > 0) {
    const candidatas = r.filter((c) => c.duracao_s < 6)
    if (candidatas.length === 0) break
    const alvo = candidatas.reduce((a, b) => (b.duracao_s < a.duracao_s ? b : a))
    alvo.duracao_s += 1
    falta -= 1
  }
  return r
}

type ValidacaoEpisodio =
  | { valido: true; valor: EpisodioOllama }
  | { valido: false; erros: string[]; falha: ErroOperacional }

function recusa(erros: string[], mensagem: string, sugestao: string): ValidacaoEpisodio {
  return { valido: false, erros, falha: new ErroOperacional(mensagem, sugestao) }
}

// 4.7 · 4.10 · Normalização (com divisão de falas longas), zod, teto de cenas e soma das durações do
// bloco (D3/D9): toda recusa devolve a lista de erros (para a nova tentativa) e o ErroOperacional final.
function validar_resposta_bloco(
  json_bruto: unknown,
  rotulo: string,
  teto: number,
  limite_s: number,
  faixa: { min: number; max: number } = { min: 3, max: 6 },
  ppm = PPM_PADRAO,
): ValidacaoEpisodio {
  // A normalização limita a 12 (teto do contrato); fora da faixa do modo, a cena é recusada abaixo.
  const resultado = validar<EpisodioOllama>(esquema_episodio, normalizar_resposta_episodio(json_bruto, 12, faixa.max, ppm))
  if (!resultado.valido) {
    const campos = resultado.problemas.map((p) => `"${p.campo}"`).join(', ')
    return recusa(
      resultado.problemas.map((p) => `campo "${p.campo}": ${p.mensagem}`),
      `Resposta do Ollama não passou na validação (campos: ${campos}).`,
      'Verifique que o JSON tem "ok": true e "cenas" (array com "descricao" string e "duracao_s" inteiro de 3 a 6).',
    )
  }
  const resposta = { ...resultado.valor, cenas: encaixar_duracoes(resultado.valor.cenas, limite_s, faixa.max, ppm) }
  const fora = resposta.cenas.filter((c) => c.duracao_s < faixa.min || c.duracao_s > faixa.max)
  if (fora.length > 0) {
    const mensagem = `O ${rotulo} tem cena com duracao_s fora de ${faixa.min} a ${faixa.max} segundos (${fora.map((c) => c.duracao_s).join(', ')}).`
    return recusa([mensagem], mensagem, `Cada cena deve durar de ${faixa.min} a ${faixa.max} segundos neste modo de vídeo.`)
  }
  // D3: acima do teto, ou da duração mesmo após o encaixe, é rejeitado; as cenas atuais ficam intactas.
  if (resposta.cenas.length > teto) {
    const mensagem = `O modelo devolveu ${resposta.cenas.length} cenas no ${rotulo}, acima do teto de ${teto} cenas.`
    return recusa([mensagem], mensagem, `Gere de novo ou aumente o teto (config enredo_max_cenas, no máximo ${TETO_CENAS_MAXIMO}).`)
  }
  const total_s = resposta.cenas.reduce((soma, c) => soma + c.duracao_s, 0)
  if (total_s > limite_s) {
    const mensagem = `O ${rotulo} ficou com ${total_s} s, acima do limite de ${limite_s} s do bloco.`
    return recusa([mensagem], mensagem, 'Gere o episódio de novo ou aumente a duração alvo do episódio no projeto.')
  }
  return { valido: true, valor: resposta }
}

// 4.10 · Últimas 3 falas gravadas do episódio n (no bloco 1, as do episódio anterior), em ordem.
function ler_falas_recentes(
  banco: DatabaseSync,
  projeto_id: string,
  episodio: number,
): Array<{ falante: string; texto_fala: string }> {
  const linhas = banco
    .prepare(`SELECT falante, texto_fala FROM cenas WHERE projeto_id = ? AND episodio = ? AND TRIM(texto_fala) <> ''
      ORDER BY ordem DESC LIMIT 3`)
    .all(projeto_id, episodio) as Array<{ falante: string; texto_fala: string }>
  return linhas.reverse()
}

// roteiro-e-objetos · D3: cenas já gravadas do episódio n, em ordem.
function ler_cenas_do_episodio(banco: DatabaseSync, projeto_id: string, episodio: number): CenaEscrita[] {
  return banco
    .prepare(`SELECT ordem, descricao, falante, texto_fala FROM cenas WHERE projeto_id = ? AND episodio = ?
      ORDER BY ordem`)
    .all(projeto_id, episodio) as unknown as CenaEscrita[]
}

// documento-por-paginas · 1.9 · D11: trechos do texto que não aparecem nas falas. Cada parágrafo tem as
// linhas juntadas (o PDF quebra linha no meio da frase) e é cortado em frases (. ! ? …); cada frase é
// cortada nos travessões do diálogo, e o pedaço que começa com verbo de fala ("disse Bia") é dispensado,
// porque a fala já vai na voz da personagem. A comparação ignora maiúsculas e pontuação; pedaços de até
// 3 palavras não contam.
const VERBOS_DE_FALA = new Set([
  'disse', 'perguntou', 'respondeu', 'falou', 'gritou', 'exclamou', 'murmurou', 'sussurrou',
  'comentou', 'explicou', 'pediu', 'chamou', 'continuou', 'completou', 'repetiu', 'retrucou',
])

function normalizar_para_conferir(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function frases_faltando(trecho: string, falas: string[]): string[] {
  const narrado = ` ${normalizar_para_conferir(falas.join(' '))} `
  const pedacos = trecho
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' '))
    .flatMap((p) => p.split(/(?<=[.!?…])\s+/))
    .flatMap((frase) => frase.split(/\s*[—–]\s*|(?:^|\s)-\s+/))
    .map((p) => p.trim())
    .filter((p) => p !== '')
  return pedacos.filter((pedaco) => {
    const norm = normalizar_para_conferir(pedaco)
    const palavras = norm.split(' ')
    if (norm === '' || palavras.length <= 3) return false
    if (VERBOS_DE_FALA.has(palavras[0])) return false
    return !narrado.includes(` ${norm} `)
  })
}

// Fase 2 por bloco (4.10 · D9): chama o Ollama para o bloco k do episódio n, valida (teto de cenas e
// limite do bloco, com encaixe e uma nova tentativa) e, numa transação, grava as cenas do bloco
// (o bloco 1 apaga antes as do episódio n; ordem a partir de max(ordem)+1), recalcula `num_cenas`,
// cria os falantes novos e, no último bloco, alonga um episódio curto. Erro não altera nada.
export async function gerar_cenas_bloco(
  banco: DatabaseSync,
  projeto_id: string,
  n: number,
  k: number,
  deps: DepsEnredo = {},
): Promise<ResultadoBloco> {
  const chat: FuncaoChatOllama = deps.chat ?? ((pedido, signal) => chat_ollama(pedido, undefined, signal))
  const signal = deps.signal
  const projeto = obter_projeto(banco, projeto_id)
  if (!projeto) {
    throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.', 404)
  }
  // modelo-padrao · D2 · O modelo do sistema, lido uma vez antes do primeiro pedido.
  const modelo = modelo_do_sistema(banco)
  const episodio = ler_episodio(banco, projeto_id, n)
  if (!episodio) {
    throw new ErroOperacional(
      `O episódio ${n} não existe neste projeto.`,
      'Gere o enredo de novo para refazer o plano de episódios.',
      404,
    )
  }
  const blocos = blocos_do_episodio(episodio)
  if (!Number.isInteger(k) || k < 1 || k > blocos.length) {
    throw new ErroOperacional(
      `O bloco ${k} não existe no episódio ${n} (que tem ${blocos.length}).`,
      'Gere o episódio de novo a partir do bloco 1.',
      404,
    )
  }
  // pacote-publicacao · 3.4 · D6: sem pacote aprovado não há chamada ao Ollama nem cena gravada.
  const pacote = exigir_pacote_aprovado(banco, projeto_id, n)
  const anterior = n > 1 ? ler_episodio(banco, projeto_id, n - 1) : undefined

  const todas_fichas = listar_personagens(banco, projeto_id)
  const personagens = so_personagens(todas_fichas)
  const duracao_min = ler_duracao_min(banco, projeto_id)
  const { alvo_s, limite_s } = duracao_do_bloco(duracao_min, blocos.length)
  const teto = teto_do_bloco(ler_teto_cenas(banco), limite_s)
  const falas_recentes = k === 1
    ? (n > 1 ? ler_falas_recentes(banco, projeto_id, n - 1) : [])
    : ler_falas_recentes(banco, projeto_id, n)
  const faixa = faixa_duracao(projeto.modo_video)
  // resumo-fiel-documento · 3.4 · D8: no modo resumo o bloco leva o texto das páginas dos seus fatos
  // como fonte de consulta, e a conferência invertida usa o recorte inteiro.
  const resumo = projeto.modo_documento === 'resumo' && Boolean(episodio.texto_fonte?.trim())
  const recorte = resumo
    ? ler_paginas_do_recorte(banco, projeto_id, ler_documento_historia(banco, projeto_id) ?? episodio.texto_fonte ?? '')
    : []
  const paginas_bloco = [...blocos[k - 1].matchAll(/^\[p\. (\d+)\]/gm)].map((m) => Number(m[1]))
  const fonte_bloco = !resumo
    ? undefined
    : paginas_bloco.length > 0
      ? texto_das_paginas(recorte, Math.min(...paginas_bloco), Math.max(...paginas_bloco))
      : (episodio.texto_fonte ?? '')
  const entrada_formato = ler_entrada_formato(banco, projeto, Boolean(episodio.texto_fonte?.trim()))
  const { forma, falas: tipo_falas } = entrada_formato.formato.dados
  const ppm = forma.ppm
  const prompt = montar_prompt_bloco(projeto, todas_fichas, episodio, anterior, {
    ...(fonte_bloco !== undefined ? { fonte: fonte_bloco } : {}),
    numero: k,
    total: blocos.length,
    texto: blocos[k - 1],
    com_documento: Boolean(episodio.texto_fonte?.trim()),
    falas_recentes,
    momentos: blocos,
    cenas_escritas: k === 1 ? [] : ler_cenas_do_episodio(banco, projeto_id, n),
    alvo_s,
    limite_s,
  }, teto, projeto.modo_documento !== 'inspiracao', memoria_ate(banco, projeto_id, n),
  entrada_formato, pacote)
  const pedido = pedido_das_fases(modelo, prompt)
  const rotulo = `bloco ${k} do episódio ${n}`

  // 4.7: recusa na validação leva a uma única nova tentativa, com os erros no prompt. Erro de
  // comunicação, tempo ou cancelamento sai direto de `chamar_ollama_json`, sem nova tentativa.
  // documento-por-paginas · 1.9 · D11: com documento no modo integral (resumo-fiel-documento · 1.3), o servidor confere se o
  // trecho foi narrado por inteiro; frase sem fala ou cena sem fala também leva à nova tentativa.
  const trecho = blocos[k - 1]
  const conferir = projeto.modo_documento === 'integral' && Boolean(episodio.texto_fonte?.trim())
  const texto_recorte = recorte.map((p) => p.texto).join('\n\n')
  const extras = [...todas_fichas.map((f) => f.nome), projeto.titulo, 'Narrador']
  const conferir_narracao = (cenas: EpisodioOllama['cenas']): { frases: string[]; termos: string[]; erros: string[] } => {
    if (resumo) {
      const termos = termos_sem_fonte(cenas.map((c) => c.texto_fala ?? ''), texto_recorte, extras)
      const erros = termos.length > 0
        ? [`termos sem fonte no documento: ${termos.map((t) => `"${t}"`).join(' | ')}. Use só nomes e números que aparecem no trecho-fonte`]
        : []
      // O resumo é narrado: cena do narrador sem fala deixaria o fato sem voz nem legenda.
      if (cenas.some((c) => narrador_sem_fala(c))) {
        erros.push('cenas do narrador sem "texto_fala": cada uma deve recontar, com outras palavras, o fato que ilustra')
      }
      return { frases: [], termos, erros }
    }
    if (!conferir) return { frases: [], termos: [], erros: [] }
    const frases = frases_faltando(trecho, cenas.map((c) => c.texto_fala ?? ''))
    const sem_fala = cenas.filter((c) => !(c.texto_fala ?? '').trim()).length
    const erros: string[] = []
    if (frases.length > 0) {
      erros.push(`frases do trecho sem narração: ${frases.map((f) => `"${f}"`).join(' | ')}. Elas devem entrar como fala do ` +
        '"narrador", em cenas próprias ou nas cenas visuais que as ilustram')
    }
    if (sem_fala > 0) erros.push('nenhuma cena pode ficar com "texto_fala" vazio')
    return { frases, termos: [], erros }
  }
  let validacao = validar_resposta_bloco(await chamar_ollama_json(chat, pedido, signal), rotulo, teto, limite_s, faixa, ppm)
  let narracao = validacao.valido ? conferir_narracao(validacao.valor.cenas) : { frases: [], termos: [], erros: [] as string[] }
  if (!validacao.valido || narracao.erros.length > 0) {
    const erros = validacao.valido ? narracao.erros : validacao.erros
    const prompt_novo = `${prompt}

A resposta anterior foi recusada por: ${erros.join('; ')}. ` +
      'Corrija e devolva o JSON completo.'
    const pedido_novo = pedido_das_fases(modelo, prompt_novo)
    const anterior = validacao
    validacao = validar_resposta_bloco(await chamar_ollama_json(chat, pedido_novo, signal), rotulo, teto, limite_s, faixa, ppm)
    // Nova tentativa fora do esquema: se a primeira era válida (só faltou narração ou sobrou termo), fica com ela.
    if (!validacao.valido && anterior.valido) validacao = anterior
    if (!validacao.valido) throw validacao.falha
    narracao = conferir_narracao(validacao.valor.cenas)
  }
  const resposta = validacao.valor
  // Resumo: narrador ainda sem fala depois da nova tentativa narra a descrição da cena (o fato recontado).
  if (resumo) for (const c of resposta.cenas) if (narrador_sem_fala(c)) c.texto_fala = c.descricao

  // Os personagens novos do bloco entram no cast (visual, gênero e voz) antes das cenas.
  const fonte = { personagens: resposta.personagens, cenas: resposta.cenas }
  limpar_falas(fonte, personagens)
  // formatos · 3.3 · D6: série só com narrador; qualquer outro falante vira "narrador" antes de gravar.
  if (tipo_falas === 'so_narrador') for (const c of resposta.cenas) if (c.texto_fala?.trim()) c.falante = 'narrador'
  const plano = planejar_cast(personagens, fonte)
  const fichas_novas: FichasPlano = { objetos: resposta.objetos, cenarios: resposta.cenarios }
  const { nome_canonico: canonico_bloco, tipos: tipos_bloco } = mapa_fichas_bloco(todas_fichas, plano, fichas_novas)
  await garantir_ingles_do_enredo(chat, modelo, resposta.cenas, plano, signal)
  const vozes = ler_vozes_elenco(banco, plano, projeto.canal_id, projeto.id)
  const ultimo_bloco = k === blocos.length

  const agora = Date.now()
  abortar_se_cancelado(signal)
  banco.exec('BEGIN')
  try {
    gravar_cast(banco, projeto_id, todas_fichas, plano, vozes, projeto.voz_narrador, fichas_novas)
    if (k === 1) {
      banco.prepare('DELETE FROM cenas WHERE projeto_id = ? AND episodio = ?').run(projeto_id, n)
      banco.prepare('UPDATE episodios SET frases_faltando = 0, termos_sem_fonte = 0 WHERE projeto_id = ? AND numero = ?').run(projeto_id, n)
      gravar_assinatura_roteiro(banco, projeto_id, n, pacote)
    }
    if (narracao.termos.length > 0) {
      banco.prepare('UPDATE episodios SET termos_sem_fonte = termos_sem_fonte + ? WHERE projeto_id = ? AND numero = ?')
        .run(narracao.termos.length, projeto_id, n)
    }
    if (narracao.frases.length > 0) {
      banco.prepare('UPDATE episodios SET frases_faltando = frases_faltando + ? WHERE projeto_id = ? AND numero = ?')
        .run(narracao.frases.length, projeto_id, n)
    }
    const { maximo } = banco
      .prepare('SELECT COALESCE(MAX(ordem), 0) AS maximo FROM cenas WHERE projeto_id = ?')
      .get(projeto_id) as { maximo: number }
    const insert_cena = banco.prepare(`
      INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio, presentes, variacao,
        prompt_visual_pt, prompt_movimento, prompt_movimento_pt, sinc_visual, sinc_movimento, cenario)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    resposta.cenas.forEach((item, indice) => {
      const ordem = maximo + indice + 1
      const falante = plano.nome_canonico.get(chave_nome(item.falante)) ?? 'narrador'
      const b = campos_bilingues(item)
      insert_cena.run(
        randomUUID(), projeto_id, ordem, item.descricao, b.visual,
        item.texto_fala, falante, item.duracao_s, computar_seed_cena(projeto_id, ordem), agora, n,
        presentes_da_cena(item.presentes, item.falante, canonico_bloco, tipos_bloco), item.variacao ?? 0,
        b.visual_pt, b.movimento, b.movimento_pt, b.sinc_visual, b.sinc_movimento,
        cenario_da_cena(item.cenario, canonico_bloco, tipos_bloco),
      )
    })
    if (ultimo_bloco) alongar_episodio_curto(banco, projeto_id, n, (duracao_min - 1) * 60)
    banco
      .prepare('UPDATE projetos SET num_cenas = (SELECT COUNT(*) FROM cenas WHERE projeto_id = ?), atualizado_em = ? WHERE id = ?')
      .run(projeto_id, agora, projeto_id)
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }

  const proximo = !ultimo_bloco ? { episodio: n, bloco: k + 1 } : null
  return { cenas: resposta.cenas.length, proximo }
}

// 4.10 · D9: depois do último bloco, um episódio abaixo do mínimo tem as cenas alongadas (até 6 s);
// se ainda faltar, é aceito assim. Roda dentro da transação do bloco.
function alongar_episodio_curto(banco: DatabaseSync, projeto_id: string, n: number, minimo_s: number): void {
  const cenas = banco
    .prepare('SELECT id, duracao_s FROM cenas WHERE projeto_id = ? AND episodio = ? ORDER BY ordem')
    .all(projeto_id, n) as Array<{ id: string; duracao_s: number }>
  if (cenas.reduce((s, c) => s + c.duracao_s, 0) >= minimo_s) return
  const atualizar = banco.prepare('UPDATE cenas SET duracao_s = ? WHERE id = ?')
  alongar_duracoes(cenas, minimo_s).forEach((c, i) => {
    if (c.duracao_s !== cenas[i].duracao_s) atualizar.run(c.duracao_s, c.id)
  })
}

// Atalho (testes): gera todos os blocos do episódio n em sequência; `proximo` diz se o plano tem o episódio n+1.
export async function gerar_cenas_episodio(
  banco: DatabaseSync,
  projeto_id: string,
  n: number,
  deps: DepsEnredo = {},
): Promise<ResultadoEpisodio> {
  let total = 0
  for (let k = 1; ; k++) {
    const r = await gerar_cenas_bloco(banco, projeto_id, n, k, deps)
    total += r.cenas
    if (!r.proximo) return { cenas: total, proximo: ler_episodio(banco, projeto_id, n + 1) !== undefined }
  }
}

// Cena do narrador (falante vazio ou "narrador") com a fala vazia ou só de espaços.
function narrador_sem_fala(c: { texto_fala?: string | null; falante?: string | null }): boolean {
  const falante = (c.falante ?? '').trim().toLowerCase()
  return (falante === '' || falante === 'narrador') && !(c.texto_fala ?? '').trim()
}
