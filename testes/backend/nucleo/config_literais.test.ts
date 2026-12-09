// endurecer-app · 1.2 a 1.6 · Nenhum caminho ou porta fora de `backend/nucleo/config.ts` (D8).
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const PROIBIDOS = [/process\.cwd\(\)/, /\b8188\b/, /\b11434\b/, /python\.exe/]

function listar_ts(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const caminho = path.join(dir, e.name)
    if (e.isDirectory()) return listar_ts(caminho)
    return e.name.endsWith('.ts') ? [caminho] : []
  })
}

function sem_comentarios(texto: string): string {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r?\n/)
    .map((l) => l.replace(/(^|\s)\/\/.*$/, ''))
    .join('\n')
}

const ARQUIVOS = listar_ts('backend')
  .map((a) => a.split(path.sep).join('/'))
  .filter((a) => a !== 'backend/nucleo/config.ts')

describe('literais de configuração', () => {
  it('varre ao menos os módulos do backend', () => {
    expect(ARQUIVOS).toContain('backend/nucleo/servidor.ts')
    expect(ARQUIVOS.length).toBeGreaterThan(20)
  })

  it('nenhum arquivo do backend (exceto config.ts) tem cwd, portas nem python.exe', () => {
    const achados: string[] = []
    for (const arquivo of ARQUIVOS) {
      sem_comentarios(readFileSync(arquivo, 'utf8')).split('\n').forEach((linha, i) => {
        if (PROIBIDOS.some((p) => p.test(linha))) achados.push(`${arquivo}:${i + 1}: ${linha.trim()}`)
      })
    }
    expect(achados).toEqual([])
  })
})
