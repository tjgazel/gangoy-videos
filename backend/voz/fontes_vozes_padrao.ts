// vozes-ampliadas · 1.4 (D3) · Fichas das vozes padrão: lê e valida `fontes.json` e resolve o WAV de cada chave.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'

export const FichaVozPadraoSchema = z.object({
  fonte: z.string().min(1),
  licenca: z.string().min(1),
  link: z.string().min(1),
  voz_origem: z.string().min(1),
  transcricao: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i),
})
export type FichaVozPadrao = z.infer<typeof FichaVozPadraoSchema>

const FontesSchema = z.record(z.string(), FichaVozPadraoSchema)

// `<dir>/amostras/<chave>.wav`
export function caminho_amostra_voz_padrao(dir_vozes_padrao: string, chave: string): string {
  return path.join(dir_vozes_padrao, 'amostras', `${chave}.wav`)
}

// Lê `<dir>/fontes.json` (chave -> ficha) e confere, para cada chave, que o WAV existe e bate com o `sha256`.
export function ler_fontes_vozes_padrao(dir_vozes_padrao: string): Record<string, FichaVozPadrao> {
  const arquivo = path.join(dir_vozes_padrao, 'fontes.json')
  if (!fs.existsSync(arquivo)) throw new Error(`fontes.json não encontrado em ${dir_vozes_padrao}`)
  const bruto: unknown = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  const lido = FontesSchema.safeParse(bruto)
  if (!lido.success) {
    const e = lido.error.issues[0]
    throw new Error(`fontes.json inválido na ficha "${String(e?.path[0] ?? '?')}": ${e?.message ?? ''}`)
  }
  for (const [chave, ficha] of Object.entries(lido.data)) {
    const wav = caminho_amostra_voz_padrao(dir_vozes_padrao, chave)
    if (!fs.existsSync(wav)) throw new Error(`WAV ausente da voz padrão "${chave}": ${wav}`)
    const sha = createHash('sha256').update(fs.readFileSync(wav)).digest('hex')
    if (sha.toLowerCase() !== ficha.sha256.toLowerCase()) throw new Error(`sha256 do WAV da voz padrão "${chave}" difere da ficha`)
  }
  return lido.data
}
