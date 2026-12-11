// vozes-ampliadas · 3.4 · D10 · Inicialização: dá voz aos personagens sem voz dos projetos existentes (spec voz-tts
// "Voz para os personagens sem voz dos projetos existentes"). Por projeto, na ordem de criação, só quem está sem
// voz recebe uma pela regra de `escolher_voz` (D8), entre as vozes do idioma do canal ou sem idioma. Quem já tem
// voz, mesmo repetida, não é tocado, então rodar de novo não muda nada. Fichas de objeto e cenário são ignoradas.
// Não mexe nas cenas: a assinatura de voz muda e elas ficam desatualizadas.
import type { DatabaseSync } from 'node:sqlite'
import { escolher_voz, type FaixaEtaria, type GeneroVoz } from './voz'
import { idioma_do_projeto } from './palavras_cena'
import { vozes_do_elenco } from './vozes_locais'

interface LinhaPersonagem {
  id: string
  voz: string | null
  genero: GeneroVoz | null
  faixa_etaria: FaixaEtaria | null
}

// Devolve quantos personagens receberam voz.
export function preencher_vozes_faltantes(banco: DatabaseSync): number {
  const projetos = banco
    .prepare('SELECT id, voz_narrador, canal_id FROM projetos ORDER BY id')
    .all() as unknown as { id: string; voz_narrador: string | null; canal_id: string | null }[]
  const ler_personagens = banco.prepare(
    "SELECT id, voz, genero, faixa_etaria FROM personagens WHERE projeto_id = ? AND coalesce(tipo, 'personagem') = 'personagem' ORDER BY criado_em, id",
  )
  const salvar = banco.prepare('UPDATE personagens SET voz = ? WHERE id = ?')
  let preenchidos = 0

  banco.exec('BEGIN')
  try {
    for (const projeto of projetos) {
      const personagens = ler_personagens.all(projeto.id) as unknown as LinhaPersonagem[]
      if (!personagens.some((p) => !p.voz?.trim())) continue
      const idioma = idioma_do_projeto(banco, projeto.canal_id) === 'en' ? 'en' : 'pt'
      const vozes = vozes_do_elenco(banco, idioma, projeto.id)
      const narrador = projeto.voz_narrador?.trim() ?? ''
      // Vozes em uso (com repetições), na ordem dos personagens, para a escolha do D8 contar o uso de cada uma.
      const em_uso = personagens.map((p) => p.voz?.trim() ?? '').filter((v) => v !== '')
      for (const p of personagens) {
        if (p.voz?.trim()) continue
        const escolhida = escolher_voz(vozes, p.genero, em_uso, narrador, p.faixa_etaria)
        if (!escolhida) continue
        salvar.run(escolhida, p.id)
        em_uso.push(escolhida)
        preenchidos++
      }
    }
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }
  return preenchidos
}
