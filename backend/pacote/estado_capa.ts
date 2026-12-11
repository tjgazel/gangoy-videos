// pacote-publicacao · 4.4 (D7) · Dados do projeto para a capa e o estado `capa` do GET do pacote:
// `existe` = o `capa.jpg` do episódio está na pasta; `desatualizada` = a assinatura gravada ao compor difere
// da das entradas de agora (prompt, variação, texto da capa e marca do canal).
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { MARCA_PADRAO, type MarcaCanal } from '../../compartilhado/contratos/canal'
import type { Pacote } from '../../compartilhado/contratos/pacote'
import { pasta_episodio } from '../nucleo/caminhos'
import { assinatura_capa } from './capa_pacote'

export interface ProjetoDaCapa {
  alias: string
  visual: string | null
  marca: MarcaCanal
}

export function projeto_da_capa(banco: DatabaseSync, projeto_id: string): ProjetoDaCapa | null {
  const p = banco
    .prepare('SELECT p.alias AS alias, p.visual AS visual, c.marca AS marca FROM projetos p LEFT JOIN canais c ON c.id = p.canal_id WHERE p.id = ?')
    .get(projeto_id) as { alias: string | null; visual: string | null; marca: string | null } | undefined
  if (!p || !p.alias) return null
  return { alias: p.alias, visual: p.visual, marca: { ...MARCA_PADRAO, ...(p.marca ? (JSON.parse(p.marca) as Partial<MarcaCanal>) : {}) } }
}

/** Pasta do episódio no disco, ou nula quando a série não tem alias. */
export function pasta_da_capa(banco: DatabaseSync, workspace: string, projeto_id: string, numero: number): string | null {
  const projeto = projeto_da_capa(banco, projeto_id)
  return projeto ? pasta_episodio(workspace, projeto.alias, numero) : null
}

export const ARQUIVO_FUNDO = 'capa_fundo.png'
export const ARQUIVO_CAPA = 'capa.jpg'

export function estado_da_capa(banco: DatabaseSync, workspace: string, projeto_id: string, numero: number, pacote: Pacote | null): { existe: boolean; desatualizada: boolean } {
  const projeto = projeto_da_capa(banco, projeto_id)
  if (!projeto || !pacote) return { existe: false, desatualizada: false }
  const existe = existsSync(path.join(pasta_episodio(workspace, projeto.alias, numero), ARQUIVO_CAPA))
  if (!existe) return { existe: false, desatualizada: false }
  const atual = assinatura_capa({ prompt: pacote.capa_prompt, variacao: pacote.capa_variacao, texto: pacote.capa_texto, marca: projeto.marca })
  return { existe: true, desatualizada: pacote.capa_assinatura !== atual }
}
