// descobrir-canais · 4.4 · Job `triar_canal` (spec radar-nichos: "Veredito \"é dark?\" pela visão
// local"; design D7). Baixa até 6 thumbnails dos últimos vídeos do canal para
// `radar/<tema_id>/thumbs/<canal_yt_id>/`, mostra ao modelo de visão do Ollama em lotes de 4 imagens
// e grava `{ veredito, tem_rosto, estilo, motivo }` no candidato. "Dark" = sem apresentador em cena.
// Sem modelo de visão o job termina em erro e o candidato continua "não avaliado".
import { mkdirSync, rmSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { esquema_triagem, type Triagem } from '../../compartilhado/contratos/radar'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { obter_config } from '../nucleo/banco'
import { pasta_radar_tema } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import { construir_pedido_chat, escolher_modelo_visao } from '../ollama/servico_ollama'
import { conteudo_json } from '../referencias/job_estudar_video'
import { MSG_SEM_MODELO_VISAO, TAMANHO_LOTE_QUADROS } from '../referencias/descrever_quadros'
import type { ChatTexto } from './pedir_json'
import { criar_radar, type Radar } from './radar'

export const NOME_JOB_TRIAR_CANAL = 'triar_canal'

export const MAX_THUMBNAILS_TRIAGEM = 6
const TEMPO_LIMITE_DOWNLOAD_MS = 20_000

export interface ParametrosTriarCanal {
  candidato_id: string
}

export interface DepsTriarCanal {
  radar: Pick<Radar, 'obter_candidato' | 'gravar_triagem'>
  resolver_workspace: () => string
  chat: ChatTexto
  modelo_visao: () => Promise<string | null>
  // Baixa a imagem de `url` para o arquivo `destino` (injetável para testar sem rede).
  baixar: (url: string, destino: string, signal?: AbortSignal) => Promise<void>
}

export async function baixar_arquivo(url: string, destino: string, signal?: AbortSignal): Promise<void> {
  const limite = AbortSignal.timeout(TEMPO_LIMITE_DOWNLOAD_MS)
  const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, limite]) : limite })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  await writeFile(destino, Buffer.from(await res.arrayBuffer()))
}

export function deps_triar_canal_padrao(o: {
  banco: DatabaseSync
  resolver_workspace: () => string
  url_ollama: string
  chat: DepsTriarCanal['chat']
}): DepsTriarCanal {
  return {
    radar: criar_radar({ banco: o.banco, resolver_workspace: o.resolver_workspace }),
    resolver_workspace: o.resolver_workspace,
    chat: o.chat,
    modelo_visao: () => escolher_modelo_visao(obter_config(o.banco, 'ollama_modelo_visao'), o.url_ollama),
    baixar: baixar_arquivo,
  }
}

// Referência do job na fila (correlação e checagem de duplicata).
export function referencia_triar_canal(tema_id: string, canal_yt_id: string): string {
  return `radar:${tema_id}:${canal_yt_id}`
}

function ler_parametros(parametros: unknown): ParametrosTriarCanal {
  const p = parametros as Partial<ParametrosTriarCanal> | null
  if (typeof p?.candidato_id !== 'string' || !p.candidato_id) {
    throw new ErroOperacional('O job de triagem não indicou o candidato.', 'Peça a triagem de novo pela tela do radar.')
  }
  return { candidato_id: p.candidato_id }
}

const PROMPT_TRIAGEM = `Você analisa thumbnails (miniaturas) dos vídeos recentes de um canal do YouTube para dizer se o canal é "dark".
Canal "dark" é o que não mostra apresentador em cena: narração sobre imagens, animação, imagens de IA ou material de arquivo.
Olhe as imagens juntas e responda SOMENTE com um objeto JSON, em português do Brasil, com os campos:
- "veredito": "sim" se o canal é dark, "nao" se um apresentador aparece em cena, "incerto" se as imagens não bastam;
- "tem_rosto": true se aparece o rosto de um apresentador ou criador em alguma imagem, senão false;
- "estilo": o estilo visual predominante, em poucas palavras (ex.: animação 2D, imagens de IA, fotos de arquivo, apresentador falando);
- "motivo": uma frase curta explicando o veredito.`

// Até 2 pedidos por lote; erro de rede ou JSON fora do formato conta como resposta inválida.
async function triar_lote(deps: DepsTriarCanal, modelo: string, images: string[], signal: AbortSignal): Promise<Triagem | null> {
  const pedido = construir_pedido_chat(modelo, [{ role: 'user', content: PROMPT_TRIAGEM, images }], { formato_json: true })
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    signal.throwIfAborted()
    try {
      const r = esquema_triagem.safeParse(conteudo_json(await deps.chat(pedido, signal)))
      if (r.success) return r.data
    } catch (erro) {
      if (signal.aborted) throw erro
    }
  }
  return null
}

// Vários lotes viram um veredito só: `sim` exige todos `sim`, qualquer `nao` vence, o resto é `incerto`.
function juntar(lotes: Triagem[]): Triagem {
  const vereditos = lotes.map((l) => l.veredito)
  const unicos = <T>(v: T[]): T[] => [...new Set(v)]
  const veredito = vereditos.includes('nao') ? 'nao' : vereditos.every((v) => v === 'sim') ? 'sim' : 'incerto'
  // O motivo vem só dos lotes que decidiram: um "não" não leva junto a frase de um lote que dizia "sim".
  const decisivos = veredito === 'nao' ? lotes.filter((l) => l.veredito === 'nao') : lotes
  return {
    veredito,
    tem_rosto: lotes.some((l) => l.tem_rosto),
    estilo: unicos(lotes.map((l) => l.estilo)).join('; '),
    motivo: unicos(decisivos.map((l) => l.motivo)).join(' '),
  }
}

export function criar_manipulador_triar_canal(deps: DepsTriarCanal): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { candidato_id } = ler_parametros(parametros)
    const candidato = deps.radar.obter_candidato(candidato_id)
    if (!candidato) throw new ErroOperacional('O candidato não foi encontrado.', 'Atualize a lista do radar.')
    const modelo = await deps.modelo_visao()
    if (!modelo) throw new ErroOperacional(MSG_SEM_MODELO_VISAO, 'Instale um modelo com visão no Ollama e peça a triagem de novo.')

    reportar(5, 'Baixando as thumbnails')
    const pasta = path.join(pasta_radar_tema(deps.resolver_workspace(), candidato.tema_id), 'thumbs', candidato.canal_yt_id)
    rmSync(pasta, { recursive: true, force: true })
    mkdirSync(pasta, { recursive: true })
    const arquivos: string[] = []
    for (const video of candidato.amostra.filter((v) => v.thumbnail).slice(0, MAX_THUMBNAILS_TRIAGEM)) {
      signal.throwIfAborted()
      const destino = path.join(pasta, `${video.video_id}.jpg`)
      try {
        await deps.baixar(video.thumbnail!, destino, signal)
        arquivos.push(destino)
      } catch (erro) {
        if (signal.aborted) throw erro
      }
    }
    if (arquivos.length === 0) {
      throw new ErroOperacional('Não foi possível baixar as thumbnails do canal.', 'Confira a conexão com a internet e peça a triagem de novo.')
    }

    const lotes: Triagem[] = []
    for (let i = 0; i < arquivos.length; i += TAMANHO_LOTE_QUADROS) {
      reportar(30 + (60 * i) / arquivos.length, 'Olhando as thumbnails')
      const images = await Promise.all(arquivos.slice(i, i + TAMANHO_LOTE_QUADROS).map(async (a) => (await readFile(a)).toString('base64')))
      const lote = await triar_lote(deps, modelo, images, signal)
      if (lote) lotes.push(lote)
    }
    if (lotes.length === 0) {
      throw new ErroOperacional(
        'O modelo de visão não devolveu um veredito válido para o canal.',
        'Confira se o modelo escolhido tem visão (ex.: qwen3.5) e peça a triagem de novo.',
      )
    }
    signal.throwIfAborted()
    deps.radar.gravar_triagem(candidato.id, juntar(lotes))
    reportar(99, 'Veredito gravado')
  }
}
