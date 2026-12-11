// formatos · 1.3 (D1) · Repositório da biblioteca global de formatos: os 3 prontos (em código, só leitura) e a tabela
// `formatos`. Spec formatos-serie: "Biblioteca global de formatos", "Modelos prontos só leitura" e "Apagar formato
// sem afetar séries" (as séries guardam a cópia; só `formato_origem_id` é zerado).
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import {
  CAMINHOS_FORMATO,
  type DadosFormato,
  type Formato,
  type OrigemCampos,
  type OrigemFormato,
  type PedidoAtualizarFormato,
  type PedidoCriarFormato,
} from '../../compartilhado/contratos/formato'
import { ErroOperacional } from '../nucleo/erros'
import { FORMATOS_PRONTOS } from './prontos'

interface Linha {
  id: string
  nome: string
  descricao: string
  origem: OrigemFormato
  referencias_ids: string
  dados: string
  origem_campos: string
  criado_em: number
  atualizado_em: number
}

export interface DepsFormatos {
  banco: DatabaseSync
  agora?: () => number
}

export interface Formatos {
  listar(): Formato[]
  obter(id: string): Formato | null
  criar(pedido: PedidoCriarFormato): Formato
  /** Formato gerado das referências (job `gerar_formato`): origem `referencias`, com a origem de cada campo. */
  criar_de_referencias(f: { nome: string; descricao: string; referencias_ids: string[]; dados: DadosFormato; origem_campos: OrigemCampos }): Formato
  atualizar(id: string, pedido: PedidoAtualizarFormato): Formato
  duplicar(id: string): Formato
  apagar(id: string): void
}

const nao_encontrado = () => new ErroOperacional('Formato não encontrado.', 'Atualize a lista de formatos.', 404)
const somente_leitura = () =>
  new ErroOperacional('Os formatos prontos não podem ser alterados nem apagados.', 'Duplique o formato para editar uma cópia.', 409)

const e_pronto = (id: string): boolean => FORMATOS_PRONTOS.some((f) => f.id === id)

const por_caminho = (d: DadosFormato, caminho: string): unknown =>
  caminho.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], d)

/** Origem dos campos depois de uma edição: o que mudou em relação a `antes` passa a `voce`. */
export function origem_apos_edicao(antes: DadosFormato, origem: OrigemCampos, depois: DadosFormato): OrigemCampos {
  const nova = { ...origem }
  for (const c of CAMINHOS_FORMATO) {
    if (JSON.stringify(por_caminho(depois, c)) !== JSON.stringify(por_caminho(antes, c))) nova[c] = 'voce'
  }
  return nova
}

function de_linha(l: Linha): Formato {
  return {
    id: l.id,
    nome: l.nome,
    descricao: l.descricao,
    origem: l.origem,
    referencias_ids: JSON.parse(l.referencias_ids) as string[],
    dados: JSON.parse(l.dados) as DadosFormato,
    origem_campos: JSON.parse(l.origem_campos) as OrigemCampos,
    criado_em: l.criado_em,
    atualizado_em: l.atualizado_em,
  }
}

export function criar_formatos({ banco, agora = Date.now }: DepsFormatos): Formatos {
  const prontos = (): Formato[] =>
    FORMATOS_PRONTOS.map((f) => ({ ...structuredClone(f), referencias_ids: [], criado_em: 0, atualizado_em: 0 }))

  const inserir = (f: { nome: string; descricao: string; origem: OrigemFormato; referencias_ids: string[]; dados: DadosFormato; origem_campos: OrigemCampos }): Formato => {
    const id = randomUUID()
    const t = agora()
    banco
      .prepare('INSERT INTO formatos (id, nome, descricao, origem, referencias_ids, dados, origem_campos, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, f.nome, f.descricao, f.origem, JSON.stringify(f.referencias_ids), JSON.stringify(f.dados), JSON.stringify(f.origem_campos), t, t)
    return obter(id) as Formato
  }

  function obter(id: string): Formato | null {
    const pronto = prontos().find((f) => f.id === id)
    if (pronto) return pronto
    const l = banco.prepare('SELECT * FROM formatos WHERE id = ?').get(id) as Linha | undefined
    return l ? de_linha(l) : null
  }

  const exigir = (id: string): Formato => obter(id) ?? (() => { throw nao_encontrado() })()

  return {
    listar() {
      const linhas = banco.prepare('SELECT * FROM formatos ORDER BY criado_em, rowid').all() as unknown as Linha[]
      return [...prontos(), ...linhas.map(de_linha)]
    },
    obter,
    criar(pedido) {
      const origem_campos = Object.fromEntries(CAMINHOS_FORMATO.map((c) => [c, 'voce'])) as OrigemCampos
      return inserir({ nome: pedido.nome, descricao: pedido.descricao ?? '', origem: 'zero', referencias_ids: [], dados: pedido.dados, origem_campos })
    },
    criar_de_referencias: (f) => inserir({ ...f, origem: 'referencias' }),
    atualizar(id, pedido) {
      if (e_pronto(id)) throw somente_leitura()
      const atual = exigir(id)
      const dados = pedido.dados ?? atual.dados
      const origem_campos = origem_apos_edicao(atual.dados, atual.origem_campos, dados)
      banco
        .prepare('UPDATE formatos SET nome = ?, descricao = ?, dados = ?, origem_campos = ?, atualizado_em = ? WHERE id = ?')
        .run(pedido.nome ?? atual.nome, pedido.descricao ?? atual.descricao, JSON.stringify(dados), JSON.stringify(origem_campos), agora(), id)
      return exigir(id)
    },
    duplicar(id) {
      const f = exigir(id)
      return inserir({
        nome: `${f.nome} (cópia)`.slice(0, 80),
        descricao: f.descricao,
        origem: 'copia',
        referencias_ids: f.referencias_ids,
        dados: f.dados,
        origem_campos: f.origem_campos,
      })
    },
    apagar(id) {
      if (e_pronto(id)) throw somente_leitura()
      exigir(id)
      banco.exec('BEGIN')
      try {
        banco.prepare('UPDATE projetos SET formato_origem_id = NULL WHERE formato_origem_id = ?').run(id)
        banco.prepare('DELETE FROM formatos WHERE id = ?').run(id)
        banco.exec('COMMIT')
      } catch (e) {
        banco.exec('ROLLBACK')
        throw e
      }
    },
  }
}
