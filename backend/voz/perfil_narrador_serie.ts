// vozes-das-referencias · 4.2 · Perfis de narrador das referências de uma série, timbres a evitar e vozes de narrador
// das outras séries do mesmo canal (design D8; spec "Perfis disponíveis para a série"). Só leitura.
import type { DatabaseSync } from 'node:sqlite'
import type { PerfilNarradorDaSerie, VozNarradorDoCanal } from '../../compartilhado/contratos/narrador'
import { ids_das_referencias } from '../pacote/exemplos_referencias'
import { resumir_narrador } from '../referencias/perfil_narrador'
import { criar_referencias } from '../referencias/referencias'
import type { VozDeReferencia } from './checagem_voz'

/** Perfil de cada referência da série (a ficha do canal; sem ela, o resumo dos vídeos). Sem perfil, fica de fora. */
export function perfis_da_serie(banco: DatabaseSync, projeto_id: string): PerfilNarradorDaSerie[] {
  const repo = criar_referencias({ banco })
  const lista: PerfilNarradorDaSerie[] = []
  for (const id of ids_das_referencias(banco, projeto_id)) {
    const ref = repo.obter(id)
    if (!ref) continue
    const perfil = ref.ficha_canal?.narrador ?? resumir_narrador(ref.videos.map((v) => v.ficha?.narrador))
    if (perfil) lista.push({ referencia_id: ref.id, referencia_nome: ref.nome, idioma: ref.idioma, perfil })
  }
  return lista
}

/** Timbre do narrador de cada vídeo estudado das referências da série (D5): a voz nova não pode se parecer com eles. */
export function timbres_a_evitar(banco: DatabaseSync, projeto_id: string): VozDeReferencia[] {
  const repo = criar_referencias({ banco })
  const timbres: VozDeReferencia[] = []
  for (const id of ids_das_referencias(banco, projeto_id)) {
    const ref = repo.obter(id)
    for (const v of ref?.videos ?? []) {
      const t = v.ficha?.narrador?.timbre
      if (Array.isArray(t) && t.length > 0 && t.every((x) => Number.isFinite(x))) timbres.push({ nome: `${ref!.nome} · ${v.titulo}`, mfcc: [...t] })
    }
  }
  return timbres
}

interface LinhaVoz {
  id: string; nome: string; descricao: string; semente: number | bigint
  genero: VozNarradorDoCanal['genero']; faixa_etaria: VozNarradorDoCanal['faixa_etaria']; serie_id: string; serie_titulo: string
}

/** Vozes desenhadas em uso como narrador de outra série do mesmo canal e ainda com a série como dona. */
export function vozes_do_canal(banco: DatabaseSync, projeto_id: string): VozNarradorDoCanal[] {
  const atual = banco.prepare('SELECT canal_id FROM projetos WHERE id = ?').get(projeto_id) as { canal_id: string | null } | undefined
  if (!atual?.canal_id) return []
  const linhas = banco.prepare(`
    SELECT v.id, v.nome, v.descricao, v.semente, v.genero, v.faixa_etaria, p.id AS serie_id, p.titulo AS serie_titulo
    FROM projetos p JOIN vozes_locais v ON 'voxcpm/' || v.id = p.voz_narrador
    WHERE p.canal_id = ? AND p.id <> ? AND v.tipo = 'desenhada' AND v.projeto_id = p.id
      AND v.descricao IS NOT NULL AND v.semente IS NOT NULL
    ORDER BY v.criada_em, v.id
  `).all(atual.canal_id, projeto_id) as unknown as LinhaVoz[]
  return linhas.map((l) => ({ ...l, voz_id: `voxcpm/${l.id}`, semente: Number(l.semente) }))
}
