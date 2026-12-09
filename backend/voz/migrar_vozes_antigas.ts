// vozes-padrao · 2.3 · Troca das vozes antigas (spec voz-tts "Troca das vozes antigas"; design D4).
// Roda no boot, logo depois de semear as vozes padrão. Toda voz de narrador ou de personagem que não
// comece com `voxcpm/` (Kokoro, ElevenLabs, id legado sem prefixo) vira uma voz padrão:
// - personagem: a regra do rodízio por gênero e faixa, só entre as vozes padrão, processando os
//   personagens em ordem de id para o resultado ser estável;
// - narrador: `narrador_m` quando o id antigo é Kokoro masculino (`pm_...`), senão `narrador_f`.
// Não mexe em áudio nem em `cenas.voz_audio`: a assinatura muda e as cenas ficam desatualizadas.
// Idempotente: ids `voxcpm/` não são tocados, então a segunda execução não troca nada.
import type { DatabaseSync } from 'node:sqlite'
import { id_voz_padrao, VOZES_PADRAO } from '../../compartilhado/contratos/vozes_padrao'
import { escolher_voz, type VozBanco } from './voz'
import { PREFIXO_VOXCPM } from './vozes_locais'

const antiga = (voz: string | null): voz is string => voz !== null && voz.trim() !== '' && !voz.startsWith(PREFIXO_VOXCPM)

// Kokoro: o 2º caractere do id nativo marca o gênero (`pm_alex` masculino). Vale também para as
// misturas (`pm_alex:60+...`) e os ajustes (`pm_alex@tom+3`), que começam pela voz base.
function kokoro_masculina(voz: string): boolean {
  return /^[a-z]m_/.test(voz.replace(/^kokoro\//, ''))
}

interface LinhaPersonagem {
  id: string
  voz: string | null
  genero: 'feminino' | 'masculino' | null
  faixa_etaria: 'crianca' | 'adulto' | 'idoso' | null
}

// Devolve quantas vozes trocou (narradores + personagens).
export function migrar_vozes_antigas(banco: DatabaseSync): number {
  const padrao: VozBanco[] = VOZES_PADRAO.map((v) => ({
    id: PREFIXO_VOXCPM + id_voz_padrao(v.chave),
    genero: v.genero,
    faixa_etaria: v.faixa_etaria,
  }))
  const narrador_f = PREFIXO_VOXCPM + id_voz_padrao('narrador_f')
  const narrador_m = PREFIXO_VOXCPM + id_voz_padrao('narrador_m')
  let trocas = 0

  const projetos = banco.prepare('SELECT id, voz_narrador FROM projetos ORDER BY id').all() as unknown as { id: string; voz_narrador: string | null }[]
  const salvar_narrador = banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?')
  const ler_personagens = banco.prepare('SELECT id, voz, genero, faixa_etaria FROM personagens WHERE projeto_id = ? ORDER BY id')
  const salvar_personagem = banco.prepare('UPDATE personagens SET voz = ? WHERE id = ?')

  banco.exec('BEGIN')
  try {
    for (const projeto of projetos) {
      let voz_narrador = projeto.voz_narrador ?? ''
      if (antiga(projeto.voz_narrador)) {
        voz_narrador = kokoro_masculina(projeto.voz_narrador) ? narrador_m : narrador_f
        salvar_narrador.run(voz_narrador, projeto.id)
        trocas++
      }
      const personagens = ler_personagens.all(projeto.id) as unknown as LinhaPersonagem[]
      const em_uso = personagens.map((p) => p.voz).filter((v): v is string => v !== null && !antiga(v))
      for (const p of personagens) {
        if (!antiga(p.voz)) continue
        const nova = escolher_voz(padrao, p.genero, em_uso, voz_narrador, p.faixa_etaria)
        if (nova === null) continue
        salvar_personagem.run(nova, p.id)
        em_uso.push(nova)
        trocas++
      }
    }
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }
  return trocas
}
