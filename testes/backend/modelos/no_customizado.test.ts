// kits-e-motores · 1.3 (D3) · Instalação do nó customizado do kit com executor falso.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { obter_kit, pasta_no } from '../../../backend/modelos/kits'
import { pasta_tmp } from '../../../backend/nucleo/caminhos'
import { instalar_no, type ExecutorComandos } from '../../../backend/modelos/no_customizado'

interface Chamada {
  comando: string
  args: string[]
  cwd: string | undefined
  restricao?: string
}

// Executor falso: registra cada chamada; o clone cria a pasta de destino
// (como o git faria) e as falhas são configuráveis por etapa.
function executor_falso(falhas: { clone?: boolean; pip?: boolean } = {}) {
  const chamadas: Chamada[] = []
  const executar: ExecutorComandos = async (comando, args, cwd) => {
    const chamada: Chamada = { comando, args, cwd }
    chamadas.push(chamada)
    if (comando === 'git' && args[0] === 'clone') {
      await mkdir(args[2], { recursive: true })
      if (falhas.clone) throw new Error('fatal: unable to access repository')
      return ''
    }
    if (comando === 'git') return ''
    if (args[0] === '-c') return '2.15.0+cu134\n'
    if (args.includes('pip')) {
      const i = args.indexOf('-c')
      chamada.restricao = await readFile(args[i + 1], 'utf8')
      if (falhas.pip) throw new Error('ERROR: No matching distribution found')
      return ''
    }
    throw new Error(`comando inesperado: ${comando} ${args.join(' ')}`)
  }
  return { chamadas, executar }
}

const NO_BASE = obter_kit('base').nos[0]

let raiz: string
beforeEach(async () => {
  raiz = await mkdtemp(path.join(os.tmpdir(), 'no-custom-'))
})
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

describe('instalar_no', () => {
  it('clona na versão fixada e instala as dependências presas ao torch atual', async () => {
    const { chamadas, executar } = executor_falso()
    const destino = pasta_no(NO_BASE, raiz)
    const python = path.join(raiz, 'ferramentas', 'python', 'python.exe')

    const r = await instalar_no(NO_BASE, { raiz, executar })

    expect(r).toEqual({ ok: true })
    expect(destino).toBe(path.join(raiz, 'ferramentas', 'comfyui', 'custom_nodes', 'ComfyUI-MMAudio'))
    expect(chamadas[0]).toMatchObject({ comando: 'git', args: ['clone', NO_BASE.repo, destino] })
    expect(chamadas[1]).toMatchObject({ comando: 'git', args: ['checkout', '8eaeb72'], cwd: destino })
    expect(chamadas[2]).toMatchObject({
      comando: python,
      args: ['-c', 'import torch;print(torch.__version__)'],
    })
    const pip = chamadas[3]
    expect(pip.comando).toBe(python)
    expect(pip.args.slice(0, 5)).toEqual(['-m', 'pip', 'install', '-r', path.join(destino, 'requirements.txt')])
    expect(pip.args[5]).toBe('-c')
    expect(pip.restricao?.trim()).toBe('torch==2.15.0+cu134')
    expect(chamadas).toHaveLength(4)
    // O arquivo de restrição é temporário e some no fim.
    expect(existsSync(pip.args[6])).toBe(false)
  })

  it('o arquivo de restrição fica em <workspace>/tmp, nunca no temp do Windows', async () => {
    const { chamadas, executar } = executor_falso()
    const workspace = path.join(raiz, 'ws')

    await instalar_no(NO_BASE, { raiz, executar, workspace })

    const restricao = chamadas[3].args[6]
    expect(path.dirname(path.dirname(restricao))).toBe(pasta_tmp(workspace))
  })

  it('falha no clone: erro em pt-BR, pasta incompleta apagada e sem pip', async () => {
    const { chamadas, executar } = executor_falso({ clone: true })

    const r = await instalar_no(NO_BASE, { raiz, executar })

    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erro).toMatch(/Não foi possível baixar o nó ComfyUI-MMAudio/)
    expect(chamadas.some((c) => c.args.includes('pip'))).toBe(false)
    expect(existsSync(pasta_no(NO_BASE, raiz))).toBe(false)
  })

  it('falha no pip: erro em pt-BR e o nó continua ausente', async () => {
    const { executar } = executor_falso({ pip: true })

    const r = await instalar_no(NO_BASE, { raiz, executar })

    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erro).toMatch(/Não foi possível instalar as dependências do nó ComfyUI-MMAudio/)
    expect(existsSync(pasta_no(NO_BASE, raiz))).toBe(false)
  })

  it('pasta do nó já existe: não faz nada', async () => {
    const { chamadas, executar } = executor_falso()
    await mkdir(pasta_no(NO_BASE, raiz), { recursive: true })

    const r = await instalar_no(NO_BASE, { raiz, executar })

    expect(r).toEqual({ ok: true })
    expect(chamadas).toHaveLength(0)
  })
})
