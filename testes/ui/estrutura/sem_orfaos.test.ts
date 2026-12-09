// Nada sobrando no renderer: arquivo de frontend/src que main.tsx não alcança, teste que importa arquivo
// inexistente e dependência do package.json sem uso falham aqui (script: testes/apoio/orfaos.mjs).
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const script = path.resolve(__dirname, '../../apoio/orfaos.mjs')

function sobras(): Record<string, string[]> {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' })
  return JSON.parse(r.stdout) as Record<string, string[]>
}

describe('sem sobras no renderer', () => {
  const achado = sobras()

  it('todo arquivo de frontend/src é alcançado a partir de main.tsx', () => {
    expect(achado.arquivos_sem_entrada).toEqual([])
  })

  it('nenhum teste importa arquivo inexistente', () => {
    expect(achado.imports_quebrados).toEqual([])
  })

  it('toda dependência do package.json é usada', () => {
    expect(achado.dependencias_sem_uso).toEqual([])
  })
})
