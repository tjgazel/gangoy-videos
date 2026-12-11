// formatos · 2.1 (D5) · Leitura da cópia do formato guardada na série (`projetos.formato`).
// É o único ponto que lê a duração do episódio: `formato.dados.forma.duracao_min`.
import type { DatabaseSync } from 'node:sqlite'
import { formato_da_serie_schema, type FormatoDaSerie } from '../../compartilhado/contratos/formato'
import { ErroOperacional } from '../nucleo/erros'

/** Converte o JSON gravado em `projetos.formato` no formato da série (validado pelo zod). */
export function parsear_formato(texto: string): FormatoDaSerie {
  return formato_da_serie_schema.parse(JSON.parse(texto))
}

/** Formato da série: aceita o projeto já lido (`{ formato }`) ou o id dele, lendo a coluna do banco. */
export function ler_formato(banco: DatabaseSync, projeto_id: string): FormatoDaSerie
export function ler_formato(projeto: { formato: FormatoDaSerie }): FormatoDaSerie
export function ler_formato(a: DatabaseSync | { formato: FormatoDaSerie }, projeto_id?: string): FormatoDaSerie {
  if (!('prepare' in a)) return a.formato
  const linha = a.prepare('SELECT formato FROM projetos WHERE id = ?').get(projeto_id as string) as { formato: string } | undefined
  if (!linha) throw new ErroOperacional('Projeto não encontrado.', 'Confira o id do projeto.', 404)
  return parsear_formato(linha.formato)
}

/** Duração-alvo do episódio, em minutos (`formato.dados.forma.duracao_min`). */
export function ler_duracao_min(banco: DatabaseSync, projeto_id: string): number {
  return ler_formato(banco, projeto_id).dados.forma.duracao_min
}
