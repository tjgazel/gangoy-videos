// pacote-publicacao · 2.1 (D3) · Exemplos de estilo para o pacote: títulos e ganchos das referências ligadas ao canal
// da série e das referências do formato de origem (sem repetir). Spec pacote-episodio: "Exemplos das referências
// estudadas".
import type { DatabaseSync } from 'node:sqlite'
import type { ExemplosPacote } from '../../compartilhado/contratos/pacote'
import { criar_referencias } from '../referencias/referencias'

export const MAX_TITULOS_EXEMPLO = 8
export const MAX_GANCHOS_EXEMPLO = 3

const VAZIO = (): ExemplosPacote => ({ titulos: [], ganchos: [] })

export function ids_das_referencias(banco: DatabaseSync, projeto_id: string): string[] {
  const projeto = banco.prepare('SELECT canal_id, formato_origem_id FROM projetos WHERE id = ?').get(projeto_id) as
    { canal_id: string | null; formato_origem_id: string | null } | undefined
  if (!projeto) return []
  const ids: string[] = []
  if (projeto.canal_id) {
    const linhas = banco.prepare('SELECT referencia_id FROM canal_referencias WHERE canal_id = ?').all(projeto.canal_id) as { referencia_id: string }[]
    ids.push(...linhas.map((l) => l.referencia_id))
  }
  if (projeto.formato_origem_id) {
    const f = banco.prepare('SELECT referencias_ids FROM formatos WHERE id = ?').get(projeto.formato_origem_id) as { referencias_ids: string } | undefined
    if (f) {
      try {
        const lista = JSON.parse(f.referencias_ids) as unknown
        if (Array.isArray(lista)) ids.push(...lista.filter((i): i is string => typeof i === 'string'))
      } catch { /* formato com lista ilegível: sem referências */ }
    }
  }
  return [...new Set(ids)]
}

/** Até 8 títulos (os de mais views) e até 3 ganchos de fichas, das referências do canal e do formato de origem. */
export function exemplos_das_referencias(banco: DatabaseSync, projeto_id: string): ExemplosPacote {
  const repo = criar_referencias({ banco })
  const videos = ids_das_referencias(banco, projeto_id)
    .flatMap((id) => repo.obter(id)?.videos ?? [])
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1))
  if (videos.length === 0) return VAZIO()
  const titulos = [...new Set(videos.map((v) => v.titulo.trim()).filter((t) => t !== ''))].slice(0, MAX_TITULOS_EXEMPLO)
  const ganchos = [...new Set(videos.map((v) => v.ficha?.descritos.gancho?.texto.trim() ?? '').filter((g) => g !== ''))].slice(0, MAX_GANCHOS_EXEMPLO)
  return { titulos, ganchos }
}
