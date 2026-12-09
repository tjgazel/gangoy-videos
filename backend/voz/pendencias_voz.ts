// voz-exclusiva-personagem · D2 · Bloqueio de áudio e vídeo sem voz: lê o projeto e as fichas do tipo
// 'personagem' e lança 409 se, no modo "personagens", algum estiver sem voz. Módulo à parte para
// `voz.ts` continuar puro (sem banco).
import type { DatabaseSync } from 'node:sqlite'
import { ErroOperacional } from '../nucleo/erros'
import { listar_personagens, so_personagens } from '../personagens/personagens'
import { obter_projeto } from '../projetos/projetos'
import { pendencias_voz } from './voz'

// Nomes dos personagens sem voz do projeto (vazio no modo "narrado" ou se o projeto não existe).
export function personagens_sem_voz(banco: DatabaseSync, projeto_id: string): string[] {
  const projeto = obter_projeto(banco, projeto_id)
  if (!projeto) return []
  return pendencias_voz(so_personagens(listar_personagens(banco, projeto_id)), projeto.modo_voz)
}

export function assegurar_vozes(banco: DatabaseSync, projeto_id: string): void {
  const nomes = personagens_sem_voz(banco, projeto_id)
  if (nomes.length === 0) return
  throw new ErroOperacional(
    `Falta voz para: ${nomes.join(', ')}.`,
    'Crie ou escolha uma voz para cada personagem na etapa Personagens.',
    409,
  )
}
