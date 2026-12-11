// pacote-publicacao · 5.1 (D8) · Job `gerar_descricao`: o Ollama (modelo do sistema) escreve a descrição e as tags do
// episódio a partir do título, da promessa, do resumo e das falas (cortadas em 6.000 caracteres). Uma nova tentativa na
// resposta inválida; as tags passam por `aparar_tags`. Falhando duas vezes o pacote não muda.
import type { DatabaseSync } from 'node:sqlite'
import { resposta_descricao_schema } from '../../compartilhado/contratos/pacote'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { pedir_json_validado, type ChatTexto } from '../radar/pedir_json'
import { criar_pacotes, type Pacotes } from './pacotes'
import { aparar_tags } from './tags_pacote'

export const NOME_JOB_GERAR_DESCRICAO = 'gerar_descricao'
export const TETO_FALAS = 6000

export interface DepsGerarDescricao {
  banco: DatabaseSync
  pacotes: Pick<Pacotes, 'editar'>
  chat: ChatTexto
  modelo: () => string
}

export function deps_gerar_descricao_padrao(o: { banco: DatabaseSync; chat: ChatTexto }): DepsGerarDescricao {
  return { banco: o.banco, pacotes: criar_pacotes({ banco: o.banco }), chat: o.chat, modelo: () => modelo_do_sistema(o.banco) }
}

/** Tira o parágrafo igual ao anterior (o modelo às vezes repete a promessa na abertura). */
export function sem_paragrafos_repetidos(texto: string): string {
  const partes = texto.split(/\n{2,}/)
  return partes.filter((p, i) => i === 0 || p.trim() !== partes[i - 1].trim()).join('\n\n')
}

export function montar_prompt_descricao(e: { titulo: string; promessa: string; resumo: string; falas: string; idioma: 'pt' | 'en' }): string {
  const idioma = e.idioma === 'en' ? 'inglês' : 'português do Brasil'
  return [
    `Escreva a descrição e as tags de um vídeo do YouTube. Idioma da descrição e das tags: ${idioma}.`,
    `Título: ${e.titulo}`,
    `Promessa do vídeo: ${e.promessa}`,
    `Resumo do episódio: ${e.resumo}`,
    `Falas do episódio (podem estar cortadas):\n${e.falas}`,
    'Regras: a descrição tem até 1.500 caracteres e a abertura (as duas primeiras linhas, o que aparece antes de "mais") apresenta a promessa do vídeo, sem repetir a mesma frase; sem inventar fatos que não estão nas falas.',
    'As tags são de 5 a 15, sem "#", curtas e sem repetição.',
    'Responda SOMENTE com um objeto JSON: {"descricao": "texto", "tags": ["tag1", "tag2"]}',
  ].join('\n\n')
}

export function criar_manipulador_gerar_descricao(deps: DepsGerarDescricao): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const p = (parametros ?? {}) as { projeto_id?: unknown; numero?: unknown }
    if (typeof p.projeto_id !== 'string' || !Number.isInteger(p.numero)) {
      throw new ErroOperacional('O job da descrição não indicou o episódio.', 'Peça a descrição pela seção Pacote do episódio.')
    }
    const projeto_id = p.projeto_id
    const numero = p.numero as number
    const modelo = deps.modelo()
    const { banco } = deps
    const linha = banco
      .prepare(`SELECT pa.titulo AS titulo, pa.promessa AS promessa, e.resumo AS resumo, c.idioma AS idioma
                FROM episodios e JOIN pacotes pa ON pa.projeto_id = e.projeto_id AND pa.numero = e.numero
                JOIN projetos p ON p.id = e.projeto_id LEFT JOIN canais c ON c.id = p.canal_id
                WHERE e.projeto_id = ? AND e.numero = ?`)
      .get(projeto_id, numero) as { titulo: string | null; promessa: string; resumo: string; idioma: 'pt' | 'en' | null } | undefined
    if (!linha || !linha.titulo) throw new ErroOperacional('O pacote do episódio ainda não foi aprovado.', 'Aprove o pacote antes de pedir a descrição.', 409)
    const falas = (banco.prepare("SELECT texto_fala FROM cenas WHERE projeto_id = ? AND episodio = ? AND texto_fala IS NOT NULL AND texto_fala <> '' ORDER BY ordem").all(projeto_id, numero) as Array<{ texto_fala: string }>)
      .map((f) => f.texto_fala).join('\n').slice(0, TETO_FALAS)
    reportar(20, 'Escrevendo a descrição')
    const gerado = await pedir_json_validado({
      chat: deps.chat, modelo, signal, esquema: resposta_descricao_schema,
      prompt: montar_prompt_descricao({ titulo: linha.titulo, promessa: linha.promessa, resumo: linha.resumo, falas, idioma: linha.idioma ?? 'pt' }),
    })
    signal.throwIfAborted()
    if (!gerado) {
      throw new ErroOperacional('O modelo de texto não conseguiu escrever a descrição do episódio.', 'Confira se o Ollama está rodando com um modelo de linguagem e peça a descrição de novo.')
    }
    deps.pacotes.editar(projeto_id, numero, { descricao: sem_paragrafos_repetidos(gerado.descricao), tags: aparar_tags(gerado.tags) })
    reportar(99, 'Descrição gravada')
  }
}
