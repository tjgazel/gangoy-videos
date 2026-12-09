// Correção do "Atualizar" do ComfyUI (08/12/2026): o `pip install -r requirements.txt`
// parava com `uninstall-no-record-file` num pacote antigo sem RECORD (comfy-aimdo) e
// deixava o código novo sem os pacotes novos. O reparo apaga o `.dist-info` quebrado
// desse pacote e repete a instalação (serve para o pip e para o uv).
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  instalar_requisitos_com_reparo,
  pacote_sem_record,
  remover_registro_sem_record,
} from '../../../backend/ferramentas/instalar_ferramentas'

const SAIDA_PIP = [
  'Installing collected packages: comfyui-workflow-templates, comfy-aimdo',
  '  Attempting uninstall: comfy-aimdo',
  '    Found existing installation: comfy-aimdo None',
  'error: uninstall-no-record-file',
  '',
  'Cannot uninstall comfy-aimdo None',
  '',
  'The package\'s contents are unknown: no RECORD file was found for comfy-aimdo.',
  '',
  'hint: You might be able to recover from this via: pip install --ignore-installed --no-deps comfy-aimdo==0.6.0',
].join('\n')

const SAIDA_UV = [
  'error: Failed to install: comfy_aimdo-0.6.2-cp39-abi3-win_amd64.whl (comfy-aimdo==0.6.2)',
  '  Caused by: failed to uninstall package at D:\\ferramentas\\python\\Lib\\site-packages\\comfy_aimdo-0.6.0.dist-info due to missing `RECORD` file',
].join('\n')

class ErroComSaida extends Error {
  constructor(mensagem: string, public saida: string) { super(mensagem) }
}

let tmp = ''
afterEach(async () => { if (tmp) await rm(tmp, { recursive: true, force: true }); tmp = '' })

describe('reparo do pip ao atualizar o ComfyUI', () => {
  it('acha o pacote sem RECORD na saída do pip e do uv', () => {
    expect(pacote_sem_record(SAIDA_PIP)).toBe('comfy-aimdo')
    expect(pacote_sem_record(SAIDA_UV)).toBe('comfy_aimdo')
    expect(pacote_sem_record('error: outra coisa')).toBeNull()
  })

  it('apaga só o .dist-info sem RECORD do pacote', async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'reparo-pip-'))
    await mkdir(path.join(tmp, 'comfy_aimdo-0.6.0.dist-info'))
    await mkdir(path.join(tmp, 'comfy_aimdo'))
    await mkdir(path.join(tmp, 'torch-2.15.0+cu134.dist-info'))
    await writeFile(path.join(tmp, 'torch-2.15.0+cu134.dist-info', 'RECORD'), '')
    expect(await remover_registro_sem_record(tmp, 'comfy-aimdo')).toBe(true)
    expect(existsSync(path.join(tmp, 'comfy_aimdo-0.6.0.dist-info'))).toBe(false)
    expect(existsSync(path.join(tmp, 'comfy_aimdo'))).toBe(true)
    expect(existsSync(path.join(tmp, 'torch-2.15.0+cu134.dist-info'))).toBe(true)
    expect(await remover_registro_sem_record(tmp, 'torch')).toBe(false)
  })

  it('remove o registro quebrado e repete a instalação', async () => {
    const chamadas: string[][] = []
    const removidos: string[] = []
    let tentativa = 0
    const executar = async (args: string[]): Promise<void> => {
      chamadas.push(args)
      if (tentativa++ === 0) throw new ErroComSaida('pip falhou', SAIDA_PIP)
    }
    await instalar_requisitos_com_reparo(executar, 'req.txt', async (p) => { removidos.push(p); return true })
    expect(removidos).toEqual(['comfy-aimdo'])
    expect(chamadas).toEqual([['-r', 'req.txt'], ['-r', 'req.txt']])
  })

  it('outro erro do pip propaga sem reparo', async () => {
    const chamadas: string[][] = []
    const executar = async (args: string[]): Promise<void> => {
      chamadas.push(args)
      throw new ErroComSaida('pip falhou: sem rede', 'ERROR: Could not find a version')
    }
    await expect(instalar_requisitos_com_reparo(executar, 'req.txt', async () => true)).rejects.toThrow('sem rede')
    expect(chamadas).toHaveLength(1)
  })

  it('desiste com o erro original se não houver registro para apagar ou após 3 reparos', async () => {
    const executar = async (): Promise<void> => { throw new ErroComSaida('pip falhou', SAIDA_PIP) }
    await expect(instalar_requisitos_com_reparo(executar, 'req.txt', async () => false)).rejects.toThrow('pip falhou')
    let tentativas = 0
    const contar = async (): Promise<void> => { tentativas++; throw new ErroComSaida('pip falhou', SAIDA_PIP) }
    await expect(instalar_requisitos_com_reparo(contar, 'req.txt', async () => true)).rejects.toThrow('pip falhou')
    expect(tentativas).toBe(4)
  })
})
