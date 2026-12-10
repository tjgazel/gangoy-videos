// consolidar-banco · D7 · Canal semente para testes que gravam projeto direto no banco.
// `projetos.canal_id` é obrigatório; este helper grava um canal (sem passar pela API) e devolve o id.
// Reaproveita o canal "Canal de teste" se já existir naquele banco.
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'

export const NOME_CANAL_SEMENTE = 'Canal de teste'

/** Devolve o id do canal semente do `banco` (cria se não existir). */
export function canal_semente(banco: DatabaseSync, nome: string = NOME_CANAL_SEMENTE): string {
  const chave = nome.trim().toLowerCase()
  const existente = banco.prepare('SELECT id FROM canais WHERE nome_chave = ?').get(chave) as { id: string } | undefined
  if (existente) return existente.id
  const id = randomUUID()
  const agora = Date.now()
  banco.prepare(`
    INSERT INTO canais (id, nome, nome_chave, publico, feito_para_criancas, idioma, marca, criado_em, atualizado_em)
    VALUES (?, ?, ?, '', 0, 'pt', '{}', ?, ?)
  `).run(id, nome.trim(), chave, agora, agora)
  return id
}
