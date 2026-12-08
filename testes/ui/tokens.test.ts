// Tarefa 1.1 · tokens.css define cores, raio e fontes do roadmap (design-estudio: tipografia local e temas).
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const caminho = path.resolve(__dirname, '../../frontend/src/estilos/tokens.css')

describe('tokens.css', () => {
  it('define cores, raio e fontes do roadmap', () => {
    const css = readFileSync(caminho, 'utf-8')

    expect(css).toMatch(/--cor-fundo:\s*#0E0F13/i)
    expect(css).toMatch(/--cor-primaria:\s*#F5A524/i)
    expect(css).toMatch(/--raio:\s*10px/)
    expect(css).toMatch(/--fonte-mono:[^;]*JetBrains Mono/)
    expect(css).toMatch(/\.mono\s*\{/)
  })
})
