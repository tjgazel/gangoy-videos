// vozes-ampliadas · 2.2 · D6 · Semear e restaurar as vozes padrão (spec voz-local-voxcpm "Vozes padrão" e
// "Semeadura das vozes padrão clonadas"). A desenhada vira só uma linha; a clonada tem a amostra do pacote
// (`banco/vozes_padrao/`) copiada para `<workspace>/vozes/padrao-<chave>.wav`, com a transcrição, a fonte, a
// licença e o link da ficha. Amostra ou ficha ausente: a voz não é cadastrada nem marcada como semeada
// (entra na próxima inicialização) e o aviso vai para o log. Quem cadastra a linha é o repositório
// (`inserir`), recebido por injeção para este arquivo não importar `vozes_locais.ts`.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { definir_config, obter_config } from '../nucleo/banco'
import { id_voz_padrao, type VozPadrao } from '../../compartilhado/contratos/vozes_padrao'
import { caminho_amostra_voz_padrao, ler_fontes_vozes_padrao, type FichaVozPadrao } from './fontes_vozes_padrao'

// Chaves já semeadas (JSON) e estado do aviso único ('pendente' | 'visto').
export const CHAVE_VOZES_PADRAO_SEMEADAS = 'vozes_padrao_semeadas'
export const CHAVE_AVISO_VOZES_PADRAO = 'aviso_vozes_padrao'
export type AvisoVozesPadrao = 'pendente' | 'visto'

// Linha pronta para o `INSERT` (o nome já resolvido; `arquivo_referencia` relativo ao workspace).
export interface NovaVozPadrao {
  id: string
  nome: string
  tipo: 'desenhada' | 'clonada'
  descricao: string | null
  semente: number
  arquivo_referencia: string | null
  transcricao_referencia: string | null
  genero: 'feminino' | 'masculino'
  faixa_etaria: 'crianca' | 'adulto' | 'idoso'
  idioma: 'pt' | 'en'
  fonte: string | null
  licenca: string | null
  link_fonte: string | null
  autorizacao_em: number | null
  criada_em: number
}

export interface DepsSemeador<V> {
  banco: DatabaseSync
  workspace: string
  lista: readonly VozPadrao[]
  dir_vozes_padrao?: string
  agora: () => number
  avisar: (mensagem: string) => void
  existe: (id: string) => boolean
  nome_livre: (nome: string, id: string) => string
  inserir: (voz: NovaVozPadrao) => V
}

export interface Semeador<V> {
  semear(): V[]
  restaurar(): V[]
  faltam(): number
  aviso(): AvisoVozesPadrao | null
  marcar_aviso_visto(): void
}

export function criar_semeador_vozes_padrao<V>(deps: DepsSemeador<V>): Semeador<V> {
  const { banco, workspace, lista, agora } = deps

  // Fichas do pacote, lidas sob demanda a cada semeadura ou restauração (só quando há clonada a cadastrar).
  // Pacote ilegível: sem fichas.
  let fichas: Record<string, FichaVozPadrao> | null = null
  const ficha_de = (chave: string): FichaVozPadrao | null => {
    if (fichas === null) {
      try {
        fichas = deps.dir_vozes_padrao ? ler_fontes_vozes_padrao(deps.dir_vozes_padrao) : {}
      } catch (erro) {
        deps.avisar(`Vozes padrão clonadas ignoradas: ${(erro as Error).message}`)
        fichas = {}
      }
    }
    return fichas[chave] ?? null
  }

  // Monta a linha; clonada sem ficha ou sem amostra devolve null (e avisa). Copia a amostra para o workspace.
  const montar = (v: VozPadrao): NovaVozPadrao | null => {
    const id = id_voz_padrao(v.chave)
    const base = {
      id, nome: deps.nome_livre(v.nome, id), semente: v.semente, genero: v.genero, faixa_etaria: v.faixa_etaria,
      idioma: v.idioma, criada_em: agora(),
    }
    if (v.tipo === 'desenhada') {
      return { ...base, tipo: 'desenhada', descricao: v.descricao, arquivo_referencia: null, transcricao_referencia: null, fonte: null, licenca: null, link_fonte: null, autorizacao_em: null }
    }
    const ficha = ficha_de(v.chave)
    const origem = deps.dir_vozes_padrao ? caminho_amostra_voz_padrao(deps.dir_vozes_padrao, v.chave) : null
    if (!ficha || !origem || !existsSync(origem)) {
      deps.avisar(`Voz padrão clonada "${v.chave}" sem amostra ou ficha no pacote; fica sem cadastrar.`)
      return null
    }
    const relativo = path.join('vozes', `${id}.wav`)
    mkdirSync(path.join(workspace, 'vozes'), { recursive: true })
    copyFileSync(origem, path.join(workspace, relativo))
    return {
      ...base, tipo: 'clonada', descricao: null, arquivo_referencia: relativo, transcricao_referencia: ficha.transcricao,
      fonte: ficha.fonte, licenca: ficha.licenca, link_fonte: ficha.link, autorizacao_em: base.criada_em,
    }
  }

  const ler_semeadas = (): string[] => {
    try {
      const valor = JSON.parse(obter_config(banco, CHAVE_VOZES_PADRAO_SEMEADAS) ?? '[]') as unknown
      return Array.isArray(valor) ? valor.filter((c): c is string => typeof c === 'string') : []
    } catch {
      return []
    }
  }

  // Cadastra as que faltam no banco; devolve as inseridas e as chaves "resolvidas" (já existiam ou foram inseridas).
  const cadastrar = (candidatas: readonly VozPadrao[]): { inseridas: V[]; resolvidas: string[] } => {
    const inseridas: V[] = []
    const resolvidas: string[] = []
    for (const v of candidatas) {
      if (deps.existe(id_voz_padrao(v.chave))) { resolvidas.push(v.chave); continue }
      const linha = montar(v)
      if (linha === null) continue
      inseridas.push(deps.inserir(linha))
      resolvidas.push(v.chave)
    }
    return { inseridas, resolvidas }
  }

  return {
    semear() {
      fichas = null
      const semeadas = new Set(ler_semeadas())
      const novas = lista.filter((v) => !semeadas.has(v.chave))
      if (novas.length === 0) return []
      const { inseridas, resolvidas } = cadastrar(novas)
      for (const chave of resolvidas) semeadas.add(chave)
      definir_config(banco, CHAVE_VOZES_PADRAO_SEMEADAS, JSON.stringify([...semeadas]))
      // Voz nova cadastrada: o aviso volta a pendente, mesmo já visto (D6).
      if (inseridas.length > 0) definir_config(banco, CHAVE_AVISO_VOZES_PADRAO, 'pendente')
      return inseridas
    },

    restaurar() {
      fichas = null
      return cadastrar(lista.filter((v) => !deps.existe(id_voz_padrao(v.chave)))).inseridas
    },

    faltam: () => lista.filter((v) => !deps.existe(id_voz_padrao(v.chave))).length,

    aviso() {
      const valor = obter_config(banco, CHAVE_AVISO_VOZES_PADRAO)
      return valor === 'pendente' || valor === 'visto' ? valor : null
    },

    marcar_aviso_visto: () => definir_config(banco, CHAVE_AVISO_VOZES_PADRAO, 'visto'),
  }
}
