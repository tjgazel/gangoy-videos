// Tarefa 6.4 · Varredura: nenhuma classe do Vuetify 2 nos componentes (D10).
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..', 'frontend', 'src')

function listar(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const completo = path.join(dir, e.name)
    if (e.isDirectory()) return listar(completo)
    return e.name.endsWith('.vue') ? [completo] : []
  })
}

const PROIBIDOS: Array<[string, RegExp]> = [
  ['body-2 (use text-body-2)', /(?<!text-)body-2/],
  ['white--text (use text-white)', /white--text/],
  ['grow (use flex-grow-1)', /(?<![\w-])grow(?![\w-])/],
  ['text-title-medium (use text-subtitle-1)', /text-title-medium/],
  ['color="medium"', /color="medium"/],
]

describe('classes do Vuetify 2', () => {
  const arquivos = listar(RAIZ)

  it('varre os .vue do frontend', () => {
    expect(arquivos.length).toBeGreaterThan(5)
  })

  for (const [nome, regex] of PROIBIDOS) {
    it(`não usa ${nome}`, () => {
      const infratores = arquivos
        .filter((f) => regex.test(readFileSync(f, 'utf-8')))
        .map((f) => path.relative(RAIZ, f))
      expect(infratores).toEqual([])
    })
  }
})
