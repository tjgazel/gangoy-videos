// pacote-publicacao · 1.3 (D2, D4, D5) · Repositório do pacote de publicação: uma linha por episódio em `pacotes`.
// Spec pacote-episodio: "Pacote do episódio", "Pacote apagado com o episódio" (cascata do banco) e "Edição do pacote".
import type { DatabaseSync } from 'node:sqlite'
import type { EstadoPacote, Pacote, PedidoAtualizarPacote, RespostaIaPacote } from '../../compartilhado/contratos/pacote'
import { ErroOperacional } from '../nucleo/erros'

interface Linha {
  titulos: string
  titulo: string | null
  promessa: string
  capa_conceito: string
  capa_texto: string
  capa_prompt: string
  capa_variacao: number
  capa_assinatura: string | null
  aprovado_em: number | null
  assinatura_roteiro: string | null
  descricao: string
  tags: string
  criado_em: number
  atualizado_em: number
}

export interface DepsPacotes {
  banco: DatabaseSync
  agora?: () => number
}

export interface PacoteLido {
  estado: EstadoPacote
  pacote: Pacote | null
}

export interface Pacotes {
  ler(projeto_id: string, numero: number): PacoteLido
  /** Grava o pacote gerado como rascunho (título e aprovação zerados; descrição, tags e capa ficam). */
  gravar_gerado(projeto_id: string, numero: number, gerado: RespostaIaPacote): PacoteLido
  /** Edita um subconjunto de campos; cria o rascunho se não existir; não desfaz a aprovação. */
  editar(projeto_id: string, numero: number, pedido: PedidoAtualizarPacote): PacoteLido
  /** D4: aprova o pacote (422 dizendo o que falta), grava `aprovado_em` e copia o título para o episódio. `ja_aprovado` = nada mudou. */
  aprovar(projeto_id: string, numero: number): PacoteLido & { ja_aprovado: boolean }
}

const MAX_VARIACOES = 5

const episodio_inexistente = () => new ErroOperacional('Episódio não encontrado.', 'Atualize a lista de episódios.', 404)
const titulo_obrigatorio = () =>
  new ErroOperacional('O título de um pacote aprovado não pode ficar vazio.', 'Escreva outro título em vez de apagar.', 409)

function converter(l: Linha): Pacote {
  return {
    titulos: JSON.parse(l.titulos) as string[],
    titulo: l.titulo,
    promessa: l.promessa,
    capa_conceito: l.capa_conceito,
    capa_texto: l.capa_texto,
    capa_prompt: l.capa_prompt,
    capa_variacao: Number(l.capa_variacao),
    capa_assinatura: l.capa_assinatura,
    aprovado_em: l.aprovado_em === null ? null : Number(l.aprovado_em),
    assinatura_roteiro: l.assinatura_roteiro,
    descricao: l.descricao,
    tags: JSON.parse(l.tags) as string[],
    criado_em: Number(l.criado_em),
    atualizado_em: Number(l.atualizado_em),
  }
}

/** Título que entra na lista de variações (no fim; passando de 5, sai a mais antiga). */
export function incluir_variacao(titulos: readonly string[], titulo: string | null): string[] {
  if (!titulo || titulos.includes(titulo)) return [...titulos]
  return [...titulos, titulo].slice(-MAX_VARIACOES)
}

/** D5: com pacote aprovado, o título do plano vale também no pacote e entra nas variações. Sem transação própria. */
export function sincronizar_titulo_do_pacote(banco: DatabaseSync, projeto_id: string, numero: number, titulo: string): void {
  const l = banco.prepare('SELECT titulo, titulos, aprovado_em FROM pacotes WHERE projeto_id = ? AND numero = ?')
    .get(projeto_id, numero) as Pick<Linha, 'titulo' | 'titulos' | 'aprovado_em'> | undefined
  const novo = titulo.trim()
  if (!l || l.aprovado_em === null || !novo || l.titulo === novo) return
  banco.prepare('UPDATE pacotes SET titulo = ?, titulos = ?, atualizado_em = ? WHERE projeto_id = ? AND numero = ?')
    .run(novo, JSON.stringify(incluir_variacao(JSON.parse(l.titulos) as string[], novo)), Date.now(), projeto_id, numero)
}

export function criar_pacotes(deps: DepsPacotes): Pacotes {
  const { banco } = deps
  const agora = deps.agora ?? Date.now

  const linha = (projeto_id: string, numero: number): Linha | undefined =>
    banco.prepare('SELECT * FROM pacotes WHERE projeto_id = ? AND numero = ?').get(projeto_id, numero) as Linha | undefined

  const exigir_episodio = (projeto_id: string, numero: number): void => {
    if (!banco.prepare('SELECT 1 FROM episodios WHERE projeto_id = ? AND numero = ?').get(projeto_id, numero)) throw episodio_inexistente()
  }

  const garantir_linha = (projeto_id: string, numero: number): void => {
    exigir_episodio(projeto_id, numero)
    const t = agora()
    banco.prepare('INSERT OR IGNORE INTO pacotes (projeto_id, numero, criado_em, atualizado_em) VALUES (?, ?, ?, ?)').run(projeto_id, numero, t, t)
  }

  const ler = (projeto_id: string, numero: number): PacoteLido => {
    const l = linha(projeto_id, numero)
    if (!l) return { estado: 'sem', pacote: null }
    return { estado: l.aprovado_em === null ? 'rascunho' : 'aprovado', pacote: converter(l) }
  }

  const em_transacao = <T>(f: () => T): T => {
    banco.exec('BEGIN')
    try {
      const r = f()
      banco.exec('COMMIT')
      return r
    } catch (erro) {
      banco.exec('ROLLBACK')
      throw erro
    }
  }

  return {
    ler,

    gravar_gerado(projeto_id, numero, gerado) {
      em_transacao(() => {
        garantir_linha(projeto_id, numero)
        banco
          .prepare(
            `UPDATE pacotes SET titulos = ?, titulo = NULL, promessa = ?, capa_conceito = ?, capa_texto = ?, capa_prompt = ?,
               aprovado_em = NULL, atualizado_em = ? WHERE projeto_id = ? AND numero = ?`,
          )
          .run(JSON.stringify(gerado.titulos), gerado.promessa, gerado.capa.conceito, gerado.capa.texto, gerado.capa.prompt, agora(), projeto_id, numero)
      })
      return ler(projeto_id, numero)
    },

    aprovar(projeto_id, numero) {
      exigir_episodio(projeto_id, numero)
      const atual = ler(projeto_id, numero)
      if (atual.estado === 'aprovado') return { ...atual, ja_aprovado: true }
      const p = atual.pacote
      const faltam = [
        !p?.titulo?.trim() && 'título escolhido',
        !p?.promessa.trim() && 'promessa',
        !p?.capa_conceito.trim() && 'conceito da capa',
        !p?.capa_texto.trim() && 'texto da capa',
      ].filter((x): x is string => x !== false && x !== undefined)
      if (faltam.length > 0) {
        throw new ErroOperacional(`Falta preencher para aprovar o pacote: ${faltam.join(', ')}.`, 'Escolha o título e complete a promessa e a capa antes de aprovar.', 422)
      }
      em_transacao(() => {
        banco.prepare('UPDATE pacotes SET aprovado_em = ?, atualizado_em = ? WHERE projeto_id = ? AND numero = ?').run(agora(), agora(), projeto_id, numero)
        banco.prepare('UPDATE episodios SET titulo = ? WHERE projeto_id = ? AND numero = ?').run(p!.titulo!.trim(), projeto_id, numero)
      })
      return { ...ler(projeto_id, numero), ja_aprovado: false }
    },

    editar(projeto_id, numero, pedido) {
      em_transacao(() => {
        garantir_linha(projeto_id, numero)
        const atual = converter(linha(projeto_id, numero)!)
        const aprovado = atual.aprovado_em !== null
        if (aprovado && pedido.titulo !== undefined && !pedido.titulo?.trim()) throw titulo_obrigatorio()
        const titulo = pedido.titulo === undefined ? atual.titulo : pedido.titulo?.trim() || null
        const base = pedido.titulos ?? atual.titulos
        const titulos = pedido.titulo === undefined ? base : incluir_variacao(base, titulo)
        banco
          .prepare(
            `UPDATE pacotes SET titulos = ?, titulo = ?, promessa = ?, capa_conceito = ?, capa_texto = ?, capa_prompt = ?,
               descricao = ?, tags = ?, atualizado_em = ? WHERE projeto_id = ? AND numero = ?`,
          )
          .run(
            JSON.stringify(titulos), titulo, pedido.promessa ?? atual.promessa, pedido.capa_conceito ?? atual.capa_conceito,
            pedido.capa_texto ?? atual.capa_texto, pedido.capa_prompt ?? atual.capa_prompt, pedido.descricao ?? atual.descricao,
            JSON.stringify(pedido.tags ?? atual.tags), agora(), projeto_id, numero,
          )
        // D5: com pacote aprovado, o título do episódio é o do pacote.
        if (aprovado && titulo) banco.prepare('UPDATE episodios SET titulo = ? WHERE projeto_id = ? AND numero = ?').run(titulo, projeto_id, numero)
      })
      return ler(projeto_id, numero)
    },
  }
}
