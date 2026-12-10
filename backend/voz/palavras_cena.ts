// narracao-primeiro · 3.3 · D2 · Apoio dos jobs de voz ao tempo por palavra da cena:
// idioma da transcrição (o do canal do projeto, `pt` por padrão) e gravação das palavras
// alinhadas em `cenas.voz_palavras` junto com a assinatura da voz que as gerou.
import type { DatabaseSync } from 'node:sqlite'
import { alinhar_palavras } from './alinhar_palavras'
import type { PalavraFala } from './transcritor'

export function idioma_do_projeto(banco: DatabaseSync, canal_id: string | null): string {
  if (!canal_id) return 'pt'
  const linha = banco.prepare('SELECT idioma FROM canais WHERE id = ?').get(canal_id) as { idioma?: string } | undefined
  return linha?.idioma === 'en' ? 'en' : 'pt'
}

// Palavras gravadas na cena, só se forem da voz atual (assinatura igual); senão null.
// Leitura única usada pela linha do tempo e pelas rotas de episódio (prévia).
export function ler_palavras_cena(
  voz_palavras: string | null, voz_palavras_assinatura: string | null, assinatura_voz: string | null,
): PalavraFala[] | null {
  if (!voz_palavras || voz_palavras_assinatura === null || voz_palavras_assinatura !== assinatura_voz) return null
  try {
    const lista = JSON.parse(voz_palavras) as PalavraFala[]
    return Array.isArray(lista) && lista.length > 0 ? lista : null
  } catch {
    return null
  }
}

// Valor das duas colunas: palavras alinhadas ao `texto` falado; sem palavras ouvidas, ambas NULL.
export function colunas_palavras(
  texto: string, ouvidas: PalavraFala[] | null, assinatura: string,
): { voz_palavras: string | null; voz_palavras_assinatura: string | null } {
  const alinhadas = ouvidas ? alinhar_palavras(texto, ouvidas) : []
  return alinhadas.length > 0
    ? { voz_palavras: JSON.stringify(alinhadas), voz_palavras_assinatura: assinatura }
    : { voz_palavras: null, voz_palavras_assinatura: null }
}
