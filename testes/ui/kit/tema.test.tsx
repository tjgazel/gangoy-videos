/// <reference types="node" />
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// frontend-react · 1.2 · Tema do renderer React: Tailwind completo (com preflight) e
// sem o contêiner `.estudio` (D1/D4).
const css = readFileSync(path.resolve(__dirname, '../../../frontend/src/estilos/tema.css'), 'utf8')

describe('tema.css do renderer React', () => {
  it('importa o Tailwind completo, sem source(none) e sem important', () => {
    expect(css).toMatch(/@import\s+["']tailwindcss["']/)
    expect(css).not.toContain('source(none)')
    expect(css).not.toMatch(/\bimportant\b/)
    expect(css).not.toContain('tailwindcss/utilities')
    expect(css).not.toContain('tailwindcss/theme')
  })

  it('define as variáveis em :root (escuro) e :root.claro', () => {
    const escuro = css.match(/:root\s*\{([^}]*)\}/)
    const claro = css.match(/:root\.claro\s*\{([^}]*)\}/)
    expect(escuro).not.toBeNull()
    expect(claro).not.toBeNull()
    for (const variavel of ['--background:', '--primary:', '--sidebar:']) {
      expect(escuro![1]).toContain(variavel)
      expect(claro![1]).toContain(variavel)
    }
  })

  it('tem a variante dark ligada à ausência da classe claro', () => {
    expect(css).toContain('@custom-variant dark')
  })

  it('não usa o contêiner .estudio', () => {
    expect(css).not.toContain('.estudio')
  })
})
