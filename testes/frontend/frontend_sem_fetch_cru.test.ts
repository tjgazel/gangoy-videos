// Tarefa 5.4 · Regra "sem fetch cru": só api.ts e config.ts falam com a API.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..', '..', 'frontend', 'src')
const PERMITIDOS = new Set(['api.ts', 'config.ts'])

function listar(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const completo = path.join(dir, e.name)
    if (e.isDirectory()) return listar(completo)
    return /\.(ts|tsx)$/.test(e.name) ? [completo] : []
  })
}

describe('frontend sem fetch cru', () => {
  const arquivos = listar(RAIZ).filter(
    (f) => !(path.dirname(f) === RAIZ && PERMITIDOS.has(path.basename(f))),
  )

  it('varre arquivos do frontend', () => {
    expect(arquivos.length).toBeGreaterThan(5)
  })

  it('não há fetch( nem 127.0. fora de api.ts e config.ts', () => {
    const infratores: string[] = []
    for (const f of arquivos) {
      const texto = readFileSync(f, 'utf-8')
      if (/\bfetch\(/.test(texto) || texto.includes('127.0.')) infratores.push(path.relative(RAIZ, f))
    }
    expect(infratores).toEqual([])
  })
})
