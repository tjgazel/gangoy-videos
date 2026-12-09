// migrar-workspace · 1.1 (D1) · Ponteiro do workspace em dados/workspace.json.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gravar_ponteiro, ler_ponteiro } from '../../../backend/sistema/ponteiro_workspace'

let base: string
let dir_dados: string

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'ponteiro-'))
  dir_dados = path.join(base, 'dados')
})
afterEach(() => {
  fs.rmSync(base, { recursive: true, force: true })
})

describe('ponteiro_workspace', () => {
  it('ida e volta, criando a pasta e sem deixar o .tmp', () => {
    gravar_ponteiro(dir_dados, { caminho: 'D:\ws', apagar_origem: 'C:\antigo' })
    expect(ler_ponteiro(dir_dados)).toEqual({ caminho: 'D:\ws', apagar_origem: 'C:\antigo' })
    expect(fs.existsSync(path.join(dir_dados, 'workspace.json.tmp'))).toBe(false)
  })

  it('apagar_origem é opcional', () => {
    gravar_ponteiro(dir_dados, { caminho: 'D:\ws' })
    expect(ler_ponteiro(dir_dados)).toEqual({ caminho: 'D:\ws' })
  })

  it('arquivo ausente dá null', () => {
    expect(ler_ponteiro(dir_dados)).toBeNull()
  })

  it('JSON inválido ou sem caminho string dá null', () => {
    fs.mkdirSync(dir_dados, { recursive: true })
    const arq = path.join(dir_dados, 'workspace.json')
    fs.writeFileSync(arq, '{quebrado')
    expect(ler_ponteiro(dir_dados)).toBeNull()
    fs.writeFileSync(arq, JSON.stringify({ caminho: 5 }))
    expect(ler_ponteiro(dir_dados)).toBeNull()
    fs.writeFileSync(arq, JSON.stringify({ outro: 'x' }))
    expect(ler_ponteiro(dir_dados)).toBeNull()
  })
})
