// migrar-workspace · 2.1 (D2) · Banco resolvido pelo ponteiro e origem apagada no boot.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { config_padrao, type Config } from '../../../backend/nucleo/config'
import { abrir_banco, obter_config } from '../../../backend/nucleo/banco'
import { concluir_boot, resolver_banco_boot } from '../../../backend/sistema/boot_workspace'
import { gravar_ponteiro, ler_ponteiro } from '../../../backend/sistema/ponteiro_workspace'
import { estado_workspace } from '../../../backend/sistema/workspace'

let raiz: string
let config: Config
let bancos: DatabaseSync[]

beforeEach(() => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'gangoy-boot-'))
  config = { ...config_padrao(), dir_dados: path.join(raiz, 'dados'), workspace_padrao: path.join(raiz, 'padrao') }
  bancos = []
})

afterEach(() => {
  for (const b of bancos) if (b.isOpen) b.close()
  fs.rmSync(raiz, { recursive: true, force: true })
})

function abrir(caminho: string): DatabaseSync {
  const b = abrir_banco(caminho)
  bancos.push(b)
  return b
}

describe('boot do workspace', () => {
  it('Boot pelo ponteiro', () => {
    const ws = path.join(raiz, 'ws')
    abrir(path.join(ws, 'gangoy.sqlite')).close()
    gravar_ponteiro(config.dir_dados, { caminho: ws })

    const resolvido = resolver_banco_boot(config)
    expect(resolvido).toEqual({ caminho_banco: path.join(ws, 'gangoy.sqlite'), workspace: ws })

    const banco = abrir(resolvido.caminho_banco)
    concluir_boot(banco, config, resolvido)
    expect(obter_config(banco, 'workspace_caminho')).toBe(ws)
  })

  it('Ponteiro para pasta inexistente', () => {
    gravar_ponteiro(config.dir_dados, { caminho: path.join(raiz, 'sumiu') })

    const resolvido = resolver_banco_boot(config)
    expect(resolvido).toEqual({ caminho_banco: path.join(config.workspace_padrao, 'gangoy.sqlite'), workspace: null })

    const banco = abrir(resolvido.caminho_banco)
    concluir_boot(banco, config, resolvido)
    expect(estado_workspace(banco, '').pronto).toBe(false)
  })

  it('Origem apagada depois de abrir o destino', () => {
    const origem = path.join(raiz, 'origem')
    fs.mkdirSync(path.join(origem, 'projetos'), { recursive: true })
    fs.writeFileSync(path.join(origem, 'projetos', 'x.txt'), 'x')
    const destino = path.join(raiz, 'destino')
    abrir(path.join(destino, 'gangoy.sqlite')).close()
    gravar_ponteiro(config.dir_dados, { caminho: destino, apagar_origem: origem })

    const resolvido = resolver_banco_boot(config)
    const banco = abrir(resolvido.caminho_banco)
    concluir_boot(banco, config, resolvido)

    expect(fs.existsSync(origem)).toBe(false)
    expect(fs.existsSync(destino)).toBe(true)
    expect(ler_ponteiro(config.dir_dados)).toEqual({ caminho: destino })
  })

  it('não apaga a origem quando ela é o próprio workspace atual', () => {
    const ws = path.join(raiz, 'ws')
    abrir(path.join(ws, 'gangoy.sqlite')).close()
    gravar_ponteiro(config.dir_dados, { caminho: ws, apagar_origem: ws })

    const resolvido = resolver_banco_boot(config)
    const banco = abrir(resolvido.caminho_banco)
    concluir_boot(banco, config, resolvido)

    expect(fs.existsSync(path.join(ws, 'gangoy.sqlite'))).toBe(true)
    expect(ler_ponteiro(config.dir_dados)).toEqual({ caminho: ws })
  })
})
