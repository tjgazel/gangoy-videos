// F0 · change corrigir-porta-em-uso:
//  - porta_em_uso: outra instância ocupa a porta → iniciar_servidor rejeita com
//    mensagem pt-BR citando o número da porta (nem TypeError, nem erro cru EADDRINUSE)
//  - porta_zero: porta 0 → o sistema atribui efêmera; inst.porta > 0 e parar() funciona
// A "outra instância" é um node:http real em porta efêmera (padrão do projeto).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { type AddressInfo } from 'node:net'
import { iniciar_servidor } from '../../../backend/nucleo/servidor'

let dir_temp: string

beforeAll(() => {
  // Banco em diretório temporário: o teste não pode poluir o workspace real.
  dir_temp = mkdtempSync(path.join(tmpdir(), 'gangoy-porta-'))
})

afterAll(() => {
  try {
    rmSync(dir_temp, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

describe('F0 — iniciar_servidor com porta em uso', () => {
  it('porta_em_uso: rejeita com mensagem pt-BR citando o número da porta', async () => {
    // "Outra instância do app" em porta efêmera.
    const fake = createServer((_req, res) => res.end('{}'))
    await new Promise<void>((resolve) => fake.listen(0, '127.0.0.1', resolve))
    const porta = (fake.address() as AddressInfo).port
    try {
      const erro: unknown = await iniciar_servidor({
        porta,
        caminho_banco: path.join(dir_temp, 'em_uso.sqlite'),
      }).then(
        () => new Error('deveria ter rejeitado'),
        (e) => e,
      )
      expect(erro).not.toBeInstanceOf(TypeError)
      expect(String(erro)).toContain(`Porta ${porta} em uso`)
      expect(String(erro)).toContain('Feche a outra instância do app e tente de novo.')
    } finally {
      await new Promise<void>((resolve) => fake.close(() => resolve()))
    }
  })

  it('porta_zero: sobe em porta efêmera e parar() funciona', async () => {
    const inst = await iniciar_servidor({
      porta: 0,
      caminho_banco: path.join(dir_temp, 'efemera.sqlite'),
    })
    expect(inst.porta).toBeGreaterThan(0)
    expect(inst.servidor).not.toBeNull()
    await inst.parar()
  })
})
