// descobrir-canais · 4.5 · Job `avaliar_nicho` (spec radar-nichos: "Parecer da IA local"; design D9).
// Entrada: o painel por idioma da última busca concluída do tema e os 10 melhores candidatos de cada
// idioma (nome, nota, inscritos, idade, veredito e 3 títulos). Saída validada pelo zod, com uma nova
// tentativa; grava o parecer na busca. Falha termina o job em erro sem tocar na busca nem no painel.
import type { DatabaseSync } from 'node:sqlite'
import { esquema_parecer, MAX_CARACTERES_RESUMO, type Candidato, type IdiomaRadar } from '../../compartilhado/contratos/radar'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { obter_config } from '../nucleo/banco'
import { ErroOperacional } from '../nucleo/erros'
import { escolher_modelo_visao } from '../ollama/servico_ollama'
import { modelo_texto_padrao } from '../referencias/job_estudar_video'
import { pedir_json_validado, type ChatTexto } from './pedir_json'
import { idade_meses } from './pontuacao'
import { criar_radar, type Radar } from './radar'

export const NOME_JOB_AVALIAR_NICHO = 'avaliar_nicho'

export const CANDIDATOS_POR_IDIOMA_NO_PARECER = 10
const TITULOS_POR_CANDIDATO = 3

export interface ParametrosAvaliarNicho {
  tema_id: string
}

export interface DepsAvaliarNicho {
  radar: Pick<Radar, 'obter_tema' | 'listar_buscas' | 'listar_candidatos' | 'gravar_parecer'>
  chat: ChatTexto
  // Config `ollama_modelo_texto`, senão o modelo do projeto mais recente, senão o de visão.
  modelo_texto: () => Promise<string | null>
  agora?: () => number
}

export function deps_avaliar_nicho_padrao(o: {
  banco: DatabaseSync
  resolver_workspace: () => string
  url_ollama: string
  chat: DepsAvaliarNicho['chat']
}): DepsAvaliarNicho {
  return {
    radar: criar_radar({ banco: o.banco, resolver_workspace: o.resolver_workspace }),
    chat: o.chat,
    modelo_texto: async () =>
      modelo_texto_padrao(o.banco) ?? (await escolher_modelo_visao(obter_config(o.banco, 'ollama_modelo_visao'), o.url_ollama)),
  }
}

// Referência do job na fila (correlação e checagem de duplicata).
export function referencia_avaliar_nicho(tema_id: string): string {
  return `radar:${tema_id}`
}

function ler_parametros(parametros: unknown): ParametrosAvaliarNicho {
  const p = parametros as Partial<ParametrosAvaliarNicho> | null
  if (typeof p?.tema_id !== 'string' || !p.tema_id) {
    throw new ErroOperacional('O job de parecer não indicou o tema.', 'Peça o parecer de novo pela tela do radar.')
  }
  return { tema_id: p.tema_id }
}

function resumir_candidato(c: Candidato, agora: number) {
  const idade = idade_meses(c.criado_no_youtube, agora)
  return {
    nome: c.nome,
    nota: c.nota,
    inscritos: c.inscritos,
    idade_meses: idade === null ? null : Math.round(idade),
    veredito: c.triagem?.veredito ?? null,
    titulos: c.amostra.slice(0, TITULOS_POR_CANDIDATO).map((v) => v.titulo),
  }
}

function montar_prompt(nome: string, painel: unknown, candidatos: Candidato[], idiomas: IdiomaRadar[], agora: number): string {
  const melhores = idiomas.map((i) => {
    const lista = candidatos.filter((c) => c.idioma === i && c.estado !== 'descartado').slice(0, CANDIDATOS_POR_IDIOMA_NO_PARECER)
    return `Melhores canais em "${i}": ${JSON.stringify(lista.map((c) => resumir_candidato(c, agora)))}`
  })
  return `Você avalia se vale a pena abrir um canal de YouTube no nicho "${nome}", a partir de números medidos pelo app.
Use SOMENTE os dados abaixo, sem inventar números. "fatia_dark" é a fração dos canais triados sem apresentador em cena;
"concentracao" é a fração das views dos últimos 30 dias nos 3 maiores canais; "pequenos_em_alta" são canais com menos de 50 mil inscritos
e views por inscrito a partir de 1.

Painel por idioma: ${JSON.stringify(painel)}
${melhores.join('\n')}

Responda SOMENTE com um objeto JSON, em português do Brasil, com os campos:
- "oportunidade": "alta", "media" ou "baixa";
- "saturacao": "alta", "media" ou "baixa";
- "riscos": lista de até 3 riscos curtos;
- "angulos": lista com exatamente 3 ângulos de conteúdo para um canal novo;
- "resumo": texto de até ${MAX_CARACTERES_RESUMO} caracteres com a conclusão.`
}

export function criar_manipulador_avaliar_nicho(deps: DepsAvaliarNicho): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { tema_id } = ler_parametros(parametros)
    const tema = deps.radar.obter_tema(tema_id)
    if (!tema) throw new ErroOperacional('O tema não foi encontrado.', 'Atualize a lista do radar.')
    const busca = deps.radar.listar_buscas(tema_id).find((b) => b.estado === 'concluida')
    if (!busca) throw new ErroOperacional('O tema ainda não tem busca concluída.', 'Busque canais do tema antes de pedir o parecer.')
    const modelo = await deps.modelo_texto()
    if (!modelo) throw new ErroOperacional('Nenhum modelo de texto do Ollama foi encontrado.', 'Instale um modelo no Ollama e peça o parecer de novo.')

    reportar(20, 'Escrevendo o parecer do nicho')
    const prompt = montar_prompt(tema.nome, busca.painel, deps.radar.listar_candidatos(tema_id), tema.idiomas, (deps.agora ?? Date.now)())
    const parecer = await pedir_json_validado({ chat: deps.chat, modelo, prompt, esquema: esquema_parecer, signal })
    if (!parecer) {
      throw new ErroOperacional(
        'O modelo de texto não conseguiu montar o parecer do nicho.',
        'Confira se o Ollama está rodando com um modelo de linguagem e peça o parecer de novo.',
      )
    }
    signal.throwIfAborted()
    deps.radar.gravar_parecer(busca.id, parecer)
    reportar(99, 'Parecer gravado')
  }
}
