// executor-jobs · 1.1 · criar_servidor aceita objeto DepsServidor ou posicionais equivalentes.
import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor } from '../../../backend/nucleo/servidor'

describe('criar_servidor: objeto e posicional', () => {
  it('objeto e posicional respondem /status', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-deps-'))
    const objeto = criar_servidor({ caminho_banco: path.join(dir, 'a.sqlite'), porta: 0 })
    const posicional = criar_servidor(path.join(dir, 'b.sqlite'), 0)
    try {
      await objeto.iniciar()
      await posicional.iniciar()
      for (const inst of [objeto, posicional]) {
        const r = await fetch(`http://127.0.0.1:${inst.porta}/status`)
        expect(r.status).toBe(200)
      }
    } finally {
      await objeto.parar()
      await posicional.parar()
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        /* temporário */
      }
    }
  })
})
