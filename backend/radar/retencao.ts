// descobrir-canais · 8.1 · Retenção dos dados de canais de terceiros coletados pelo radar: candidatos
// (e as miniaturas deles) e buscas (painel e parecer derivados) somem em até 30 dias após a coleta.
// Temas ficam (são do usuário). Candidato que virou referência pelo "Estudar" é apagado como os outros:
// a referência em `referencias/` continua (FK SET NULL).
import { rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { pasta_radar_tema } from '../nucleo/caminhos'

export const DIAS_RETENCAO_RADAR = 30
const DIA_MS = 24 * 60 * 60 * 1000

interface LinhaVelha { id: string; tema_id: string; canal_yt_id: string }

export function limpar_radar_antigo(banco: DatabaseSync, resolver_workspace: () => string, agora: number): void {
  const limite = agora - DIAS_RETENCAO_RADAR * DIA_MS
  const velhos = banco.prepare('SELECT id, tema_id, canal_yt_id FROM candidatos WHERE atualizado_em < ?').all(limite) as unknown as LinhaVelha[]
  if (velhos.length > 0) {
    const workspace = resolver_workspace()
    for (const c of velhos) {
      rmSync(path.join(pasta_radar_tema(workspace, c.tema_id), 'thumbs', c.canal_yt_id), { recursive: true, force: true })
    }
  }
  banco.prepare('DELETE FROM candidatos WHERE atualizado_em < ?').run(limite)
  banco.prepare('DELETE FROM buscas WHERE criada_em < ?').run(limite)
}

// Roda já e depois a cada 24 h, sem ação do usuário. Devolve a função que cancela o intervalo.
export function agendar_retencao_radar(banco: DatabaseSync, resolver_workspace: () => string, agora: () => number): () => void {
  const rodar = (): void => {
    try { limpar_radar_antigo(banco, resolver_workspace, agora()) } catch (e) { console.error('Falha na limpeza do radar:', e) }
  }
  rodar()
  const timer = setInterval(rodar, DIA_MS)
  timer.unref?.()
  return () => clearInterval(timer)
}
