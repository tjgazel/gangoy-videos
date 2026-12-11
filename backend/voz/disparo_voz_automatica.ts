// vozes-automaticas · 3.5 (D5) · Disparo derivado do banco: enfileira o job `criar_voz_personagem` (batch) para cada
// personagem com gênero que está sem voz ou com voz repetida (fica de fora o mais antigo dos que dividem a voz).
// Não enfileira para quem já teve tentativa (`voz_tentada_em`), já tem fala sintetizada, já tem job pendente ou
// em execução, nem quando o VoxCPM2 não está pronto. Nada é gravado nos personagens: a tentativa é marcada pelo job.
import type { DatabaseSync } from 'node:sqlite'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { Job } from '../fila/fila_jobs'

interface LinhaPersonagem {
  id: string
  nome: string
  voz: string | null
  genero: string | null
  voz_tentada_em: number | null
}

const PREFIXO = 'voxcpm/'
// `padrao-adulto_m1` e `voxcpm/padrao-adulto_m1` são a mesma voz.
const chave_voz = (voz: string): string => (voz.startsWith(PREFIXO) ? voz : PREFIXO + voz)

export async function enfileirar_vozes_automaticas(
  banco: DatabaseSync,
  executor: ExecutorJobs,
  projeto_id: string,
  workspace: string,
  pronto: () => boolean | Promise<boolean>,
): Promise<Job[]> {
  let motor_pronto = false
  try { motor_pronto = Boolean(await pronto()) } catch { /* motor ausente */ }
  if (!motor_pronto) return []

  const personagens = banco
    .prepare("SELECT id, nome, voz, genero, voz_tentada_em FROM personagens WHERE projeto_id = ? AND coalesce(tipo, 'personagem') = 'personagem' ORDER BY criado_em, id")
    .all(projeto_id) as unknown as LinhaPersonagem[]
  const ja_visto = new Set<string>()
  const ativo = banco.prepare("SELECT 1 FROM jobs WHERE referencia = ? AND status IN ('pendente', 'executando') LIMIT 1")
  const com_audio = banco.prepare("SELECT 1 FROM cenas WHERE projeto_id = ? AND falante = ? AND coalesce(voz_audio, '') <> '' LIMIT 1")
  const criados: Job[] = []

  for (const p of personagens) {
    const voz = p.voz?.trim() ?? ''
    // Na ordem de criação, quem chega primeiro "dono" da voz; os seguintes com a mesma voz são os repetidos.
    const repetida = voz !== '' && ja_visto.has(chave_voz(voz))
    if (voz !== '') ja_visto.add(chave_voz(voz))
    if (voz !== '' && !repetida) continue
    if (!p.genero || p.voz_tentada_em !== null) continue
    const referencia = `voz_auto:${p.id}`
    if (ativo.get(referencia)) continue
    if (com_audio.get(projeto_id, p.nome.trim())) continue
    criados.push(executor.enfileirar({
      nome: 'criar_voz_personagem',
      prioridade: 'batch',
      projeto_id,
      referencia,
      parametros: { projeto_id, personagem_id: p.id, voz_anterior: voz === '' ? null : voz, origem: 'automatico', workspace },
    }))
  }
  return criados
}
