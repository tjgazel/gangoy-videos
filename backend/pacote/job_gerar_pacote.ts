// pacote-publicacao · 2.3 (D3) · Job `gerar_pacote`: o Ollama devolve 5 títulos, a promessa e a capa num JSON validado
// pelo zod (uma nova tentativa com o motivo, via `pedir_json_validado`). Grava o pacote como rascunho; falhando duas
// vezes o job termina em erro sem alterar o pacote existente. O modelo é o do sistema, lido na entrada.
import type { DatabaseSync } from 'node:sqlite'
import { resposta_ia_pacote_schema } from '../../compartilhado/contratos/pacote'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { modelo_do_sistema } from '../ollama/modelo_sistema'
import { ler_entrada_formato } from '../roteiro/ler_entrada_formato'
import { pedir_json_validado, type ChatTexto } from '../radar/pedir_json'
import { exemplos_das_referencias } from './exemplos_referencias'
import { criar_pacotes, type Pacotes } from './pacotes'
import { montar_prompt_pacote } from './prompt_pacote'

export const NOME_JOB_GERAR_PACOTE = 'gerar_pacote'

export interface DepsGerarPacote {
  banco: DatabaseSync
  pacotes: Pick<Pacotes, 'gravar_gerado'>
  chat: ChatTexto
  // modelo-padrao · D3 · O modelo do sistema; sem ele lança o erro padrão.
  modelo: () => string
}

export function deps_gerar_pacote_padrao(o: { banco: DatabaseSync; chat: ChatTexto }): DepsGerarPacote {
  return { banco: o.banco, pacotes: criar_pacotes({ banco: o.banco }), chat: o.chat, modelo: () => modelo_do_sistema(o.banco) }
}

interface ParametrosGerarPacote {
  projeto_id: string
  numero: number
  instrucao?: string
}

function ler_parametros(parametros: unknown): ParametrosGerarPacote {
  const p = (parametros ?? {}) as Partial<ParametrosGerarPacote>
  if (typeof p.projeto_id !== 'string' || !Number.isInteger(p.numero)) {
    throw new ErroOperacional('O job do pacote não indicou o episódio.', 'Peça a geração do pacote pela tela do episódio.')
  }
  return { projeto_id: p.projeto_id, numero: p.numero as number, instrucao: typeof p.instrucao === 'string' ? p.instrucao : undefined }
}

const lista_de_textos = (json: string | null): string[] => {
  try {
    const l = JSON.parse(json ?? 'null') as unknown
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function criar_manipulador_gerar_pacote(deps: DepsGerarPacote): ManipuladorJob {
  return async ({ parametros, signal, reportar }) => {
    const { projeto_id, numero, instrucao } = ler_parametros(parametros)
    const modelo = deps.modelo()
    const { banco } = deps
    const projeto = banco
      .prepare('SELECT id, titulo, enredo, canal_id, documento_historia, modo_documento FROM projetos WHERE id = ?')
      .get(projeto_id) as { id: string; titulo: string; enredo: string | null; canal_id: string | null; documento_historia: string | null; modo_documento: 'integral' | 'resumo' | 'inspiracao' } | undefined
    const episodio = banco
      .prepare('SELECT titulo, resumo, blocos FROM episodios WHERE projeto_id = ? AND numero = ?')
      .get(projeto_id, numero) as { titulo: string; resumo: string; blocos: string | null } | undefined
    if (!projeto || !episodio) throw new ErroOperacional('Episódio não encontrado.', 'Atualize a lista de episódios e peça o pacote de novo.', 404)
    const anteriores = (banco.prepare('SELECT titulo FROM episodios WHERE projeto_id = ? AND numero < ? ORDER BY numero').all(projeto_id, numero) as { titulo: string }[])
      .map((e) => e.titulo.trim()).filter((t) => t !== '')
    const entrada = ler_entrada_formato(banco, projeto, projeto.documento_historia !== null)
    reportar(10, 'Montando o pedido do pacote')
    const prompt = montar_prompt_pacote({
      serie: { titulo: projeto.titulo, enredo: projeto.enredo },
      // Com documento os blocos são trechos do texto, não momentos.
      episodio: { numero, titulo: episodio.titulo, resumo: episodio.resumo, momentos: projeto.documento_historia === null ? lista_de_textos(episodio.blocos) : [] },
      anteriores,
      formato: entrada.formato,
      canal: entrada.canal,
      exemplos: exemplos_das_referencias(banco, projeto_id),
      instrucao,
    })
    reportar(30, 'Escrevendo o pacote')
    const gerado = await pedir_json_validado({ chat: deps.chat, modelo, prompt, esquema: resposta_ia_pacote_schema, signal })
    signal.throwIfAborted()
    if (!gerado) {
      throw new ErroOperacional(
        'O modelo de texto não conseguiu montar o pacote do episódio.',
        'Confira se o Ollama está rodando com um modelo de linguagem e gere o pacote de novo.',
      )
    }
    deps.pacotes.gravar_gerado(projeto_id, numero, gerado)
    reportar(99, 'Pacote gravado')
  }
}
