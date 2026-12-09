// voz-exclusiva-personagem · 4.1 · Ajuste das vozes dos projetos existentes (spec voz-tts "Ajuste das
// vozes dos projetos existentes"; design D5). Roda no boot, logo depois de `migrar_vozes_antigas`.
// Por projeto, percorre os personagens em ordem de id:
// - o primeiro dono de uma voz a mantém;
// - quem repete uma voz já usada, usa a voz do narrador do projeto ou uma voz padrão de narrador a perde;
// - todo personagem sem voz recebe a primeira voz livre do catálogo (`escolher_voz`) ou fica sem voz.
// Fichas de objeto/cenário são ignoradas. Não mexe nas cenas: a assinatura de voz muda e elas ficam
// desatualizadas. Idempotente: num projeto já ajustado nada muda.
import type { DatabaseSync } from 'node:sqlite'
import { e_narrador_padrao } from '../../compartilhado/contratos/vozes_padrao'
import { escolher_voz, type FaixaEtaria, type GeneroVoz } from './voz'
import { vozes_do_elenco } from './vozes_locais'

interface LinhaPersonagem {
  id: string
  voz: string | null
  genero: GeneroVoz | null
  faixa_etaria: FaixaEtaria | null
}

// Devolve quantos personagens tiveram a voz alterada.
export function ajustar_vozes_exclusivas(banco: DatabaseSync): number {
  const vozes = vozes_do_elenco(banco)
  const projetos = banco.prepare('SELECT id, voz_narrador FROM projetos ORDER BY id').all() as unknown as { id: string; voz_narrador: string | null }[]
  const ler_personagens = banco.prepare(
    "SELECT id, voz, genero, faixa_etaria FROM personagens WHERE projeto_id = ? AND coalesce(tipo, 'personagem') = 'personagem' ORDER BY criado_em, id",
  )
  const salvar = banco.prepare('UPDATE personagens SET voz = ? WHERE id = ?')
  let mudancas = 0

  banco.exec('BEGIN')
  try {
    for (const projeto of projetos) {
      const narrador = projeto.voz_narrador?.trim() ?? ''
      const personagens = ler_personagens.all(projeto.id) as unknown as LinhaPersonagem[]
      const em_uso: string[] = []
      // 1ª passada: quem mantém a voz entra em `em_uso`; os demais ficam sem voz (por enquanto).
      const nova = new Map<string, string | null>()
      for (const p of personagens) {
        const voz = p.voz?.trim() ?? ''
        if (voz !== '' && !em_uso.includes(voz) && voz !== narrador && !e_narrador_padrao(voz)) {
          em_uso.push(voz)
          nova.set(p.id, p.voz)
        } else {
          nova.set(p.id, null)
        }
      }
      // 2ª passada: cada personagem sem voz recebe a primeira voz livre, se houver.
      for (const p of personagens) {
        if (nova.get(p.id) !== null) continue
        const escolhida = escolher_voz(vozes, p.genero, em_uso, narrador, p.faixa_etaria)
        if (escolhida) em_uso.push(escolhida)
        nova.set(p.id, escolhida)
      }
      for (const p of personagens) {
        const voz = nova.get(p.id) ?? null
        if (voz === p.voz) continue
        salvar.run(voz, p.id)
        mudancas++
      }
    }
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }
  return mudancas
}
