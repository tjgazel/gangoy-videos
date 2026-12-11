// pacote-publicacao · 3.4 (D6) · O que o roteiro lê e grava do pacote do episódio: o pacote aprovado que entra
// nos prompts das cenas e a assinatura (título + promessa) gravada ao escrever o bloco 1.
import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { ErroOperacional } from '../nucleo/erros'

export interface PacoteAprovado {
  titulo: string
  promessa: string
}

/** Hash de título + promessa: o que o roteiro usou, comparado com o pacote atual no `GET` do pacote. */
export function assinatura_do_pacote(titulo: string, promessa: string): string {
  return createHash('sha256').update(`${titulo}\n${promessa}`).digest('hex')
}

interface LinhaPacote {
  titulo: string | null
  promessa: string
  aprovado_em: number | null
}

/** Pacote aprovado do episódio, ou erro em pt-BR (409) quando falta ou está em rascunho. */
export function exigir_pacote_aprovado(banco: DatabaseSync, projeto_id: string, numero: number): PacoteAprovado {
  const l = banco.prepare('SELECT titulo, promessa, aprovado_em FROM pacotes WHERE projeto_id = ? AND numero = ?')
    .get(projeto_id, numero) as LinhaPacote | undefined
  if (!l || l.aprovado_em === null || !l.titulo) {
    throw new ErroOperacional(
      `O pacote do episódio ${numero} ainda não foi aprovado.`,
      'Gere e aprove o pacote do episódio (título, promessa e capa) antes de escrever as cenas.',
      409,
    )
  }
  return { titulo: l.titulo, promessa: l.promessa }
}

/** Grava a assinatura do roteiro no pacote (ao escrever o bloco 1). */
export function gravar_assinatura_roteiro(banco: DatabaseSync, projeto_id: string, numero: number, pacote: PacoteAprovado): void {
  banco.prepare('UPDATE pacotes SET assinatura_roteiro = ? WHERE projeto_id = ? AND numero = ?')
    .run(assinatura_do_pacote(pacote.titulo, pacote.promessa), projeto_id, numero)
}
