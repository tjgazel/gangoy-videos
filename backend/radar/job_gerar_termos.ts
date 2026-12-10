// descobrir-canais · 4.1 · Job `gerar_termos` (spec radar-nichos: "Termos de busca sugeridos e
// revisados"; design D8). Pede à IA local de 3 a 8 termos de busca por idioma do tema, a partir das
// palavras-chave e das exclusões, e grava a sugestão no tema. Nunca cria nem dispara busca: o usuário
// revisa os termos antes. Em erro, os termos anteriores do tema ficam como estavam.
import type { DatabaseSync } from 'node:sqlite'
import * as z from 'zod'
import { MAX_CARACTERES_TERMO, type IdiomaRadar, type Tema, type TermosTema } from '../../compartilhado/contratos/radar'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { obter_config } from '../nucleo/banco'
import { ErroOperacional } from '../nucleo/erros'
import { escolher_modelo_visao } from '../ollama/servico_ollama'
import { modelo_texto_padrao } from '../referencias/job_estudar_video'
import { pedir_json_validado, type ChatTexto } from './pedir_json'
import { criar_radar, type Radar } from './radar'

export const NOME_JOB_GERAR_TERMOS = 'gerar_termos'

export const MIN_TERMOS_SUGERIDOS = 3
export const MAX_TERMOS_SUGERIDOS = 8

const NOME_IDIOMA: Record<IdiomaRadar, string> = { pt: 'português do Brasil', en: 'inglês' }

export interface ParametrosGerarTermos {
  tema_id: string
}

export interface DepsGerarTermos {
  radar: Pick<Radar, 'obter_tema' | 'editar_tema'>
  chat: ChatTexto
  // Config `ollama_modelo_texto`, senão o modelo do projeto mais recente, senão o de visão.
  modelo_texto: () => Promise<string | null>
}

export function deps_gerar_termos_padrao(o: {
  banco: DatabaseSync
  resolver_workspace: () => string
  url_ollama: string
  chat: DepsGerarTermos['chat']
}): DepsGerarTermos {
  return {
    radar: criar_radar({ banco: o.banco, resolver_workspace: o.resolver_workspace }),
    chat: o.chat,
    modelo_texto: async () =>
      modelo_texto_padrao(o.banco) ?? (await escolher_modelo_visao(obter_config(o.banco, 'ollama_modelo_visao'), o.url_ollama)),
  }
}

// Referência do job na fila (correlação e checagem de duplicata).
export function referencia_gerar_termos(tema_id: string): string {
  return `radar:${tema_id}`
}

function ler_parametros(parametros: unknown): ParametrosGerarTermos {
  const p = parametros as Partial<ParametrosGerarTermos> | null
  if (typeof p?.tema_id !== 'string' || !p.tema_id) {
    throw new ErroOperacional('O job de termos não indicou o tema.', 'Peça os termos de novo pela tela do radar.')
  }
  return { tema_id: p.tema_id }
}

const esquema_lista = z.array(z.string().trim().min(1).max(MAX_CARACTERES_TERMO)).min(MIN_TERMOS_SUGERIDOS).max(MAX_TERMOS_SUGERIDOS)

function esquema_resposta(idiomas: IdiomaRadar[]) {
  return z.object(Object.fromEntries(idiomas.map((i) => [i, esquema_lista])) as Record<IdiomaRadar, typeof esquema_lista>)
}

function montar_prompt(tema: Tema): string {
  const idiomas = tema.idiomas.map((i) => `- "${i}": ${NOME_IDIOMA[i]}`).join('\n')
  const exclusoes = tema.exclusoes.length ? tema.exclusoes.join(', ') : 'nenhuma'
  return `Você ajuda a achar canais do YouTube de um nicho, com buscas por vídeos recentes e muito vistos.
Sugira termos de busca (como uma pessoa digitaria no YouTube) para o tema "${tema.nome}".

Palavras-chave do tema: ${tema.palavras_chave.join(', ')}
Assuntos a evitar (exclusões): ${exclusoes}

Responda SOMENTE com um objeto JSON cujas chaves são os idiomas abaixo e cujos valores são listas de
${MIN_TERMOS_SUGERIDOS} a ${MAX_TERMOS_SUGERIDOS} termos de busca, cada um com até ${MAX_CARACTERES_TERMO} caracteres,
escritos no idioma da chave, sem repetir termos e sem usar as exclusões:
${idiomas}`
}

export function criar_manipulador_gerar_termos(deps: DepsGerarTermos): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { tema_id } = ler_parametros(parametros)
    const tema = deps.radar.obter_tema(tema_id)
    if (!tema) throw new ErroOperacional('O tema não foi encontrado.', 'Atualize a lista do radar.')
    const modelo = await deps.modelo_texto()
    if (!modelo) throw new ErroOperacional('Nenhum modelo de texto do Ollama foi encontrado.', 'Instale um modelo no Ollama e peça os termos de novo.')
    reportar(20, 'Sugerindo os termos de busca')
    const termos = await pedir_json_validado({ chat: deps.chat, modelo, prompt: montar_prompt(tema), esquema: esquema_resposta(tema.idiomas), signal })
    if (!termos) {
      throw new ErroOperacional(
        'O modelo de texto não conseguiu sugerir os termos de busca.',
        'Confira se o Ollama está rodando com um modelo de linguagem e peça os termos de novo, ou escreva os termos à mão.',
      )
    }
    signal.throwIfAborted()
    deps.radar.editar_tema(tema.id, {
      nome: tema.nome,
      palavras_chave: tema.palavras_chave,
      exclusoes: tema.exclusoes,
      idiomas: tema.idiomas,
      canal_id: tema.canal_id,
      termos: termos as TermosTema,
    })
    reportar(99, 'Termos gravados')
  }
}
