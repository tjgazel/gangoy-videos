// kits-e-motores · 1.3 (D3) · Instala o nó customizado de um kit: clone na
// versão fixada em ferramentas/comfyui/custom_nodes/<pasta> e pip no Python do
// ComfyUI com o torch preso à versão instalada (arquivo de restrição `-c`).
// O executor de comandos é injetável — os testes usam um falso.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { config_padrao, NOME_PYTHON_EXE } from '../nucleo/config'
import { garantir_pasta_tmp, opcoes_python, type ResultadoInstalacao } from '../ferramentas/instalar_ferramentas'
import { pasta_no, type NoCustomizado } from './kits'

// Roda um comando e devolve o stdout; rejeita com Error se o código não for 0.
export type ExecutorComandos = (comando: string, args: string[], cwd?: string) => Promise<string>

export interface OpcoesInstalarNo {
  raiz?: string
  workspace?: string
  executar?: ExecutorComandos
}

// Executor real: mesmo env do pip de instalar_ferramentas (TEMP/TMP em <workspace>/tmp), com o cwd pedido; o erro leva o fim do stderr.
export const executor_real: ExecutorComandos = (comando, args, cwd) =>
  new Promise((resolve, reject) => {
    let saida = ''
    let falha = ''
    const { env } = opcoes_python(comando)
    const filho = spawn(comando, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    filho.stdout.on('data', (d: unknown) => { saida += String(d) })
    filho.stderr.on('data', (d: unknown) => { falha += String(d) })
    filho.on('error', (erro: Error) =>
      reject(new Error(`Não foi possível executar ${path.basename(comando)}: ${erro.message}`)),
    )
    filho.on('close', (codigo: number | null) => {
      if (codigo === 0) { resolve(saida); return }
      const fim = falha.trim().split(/\r?\n/).slice(-3).join(' ').slice(-300)
      reject(new Error(`${path.basename(comando)} ${args[0] ?? ''} falhou (código ${codigo}). ${fim}`))
    })
  })

function detalhe(erro: unknown): string {
  return erro instanceof Error && erro.message.trim() ? ` ${erro.message.trim()}` : ''
}

// Pasta do nó já presente → não faz nada (o estado do kit já o conta como
// instalado). Qualquer falha apaga a pasta criada aqui, para o nó continuar
// `ausente` e o kit `parcial`, e devolve o erro em pt-BR.
export async function instalar_no(no: NoCustomizado, opcoes: OpcoesInstalarNo = {}): Promise<ResultadoInstalacao> {
  const raiz = opcoes.raiz ?? config_padrao().raiz_app
  const executar = opcoes.executar ?? executor_real
  const destino = pasta_no(no, raiz)
  if (existsSync(destino)) return { ok: true }
  const python = path.join(raiz, 'ferramentas', 'python', NOME_PYTHON_EXE)
  const cwd_python = path.dirname(python)

  try {
    await executar('git', ['clone', no.repo, destino])
    await executar('git', ['checkout', no.commit], destino)
  } catch (erro) {
    await rm(destino, { recursive: true, force: true })
    return { ok: false, erro: `Não foi possível baixar o nó ${no.nome} (${no.repo} @ ${no.commit}).${detalhe(erro)}` }
  }

  let pasta_tmp: string | null = null
  try {
    const versao = (await executar(python, ['-c', 'import torch;print(torch.__version__)'], cwd_python)).trim()
    if (!versao) throw new Error('versão do torch não encontrada no Python do ComfyUI.')
    pasta_tmp = await mkdtemp(path.join(garantir_pasta_tmp(opcoes.workspace), 'gangoy-restricao-'))
    const restricao = path.join(pasta_tmp, 'restricao.txt')
    await writeFile(restricao, `torch==${versao}\n`, 'utf8')
    await executar(
      python,
      ['-m', 'pip', 'install', '-r', path.join(destino, 'requirements.txt'), '-c', restricao],
      cwd_python,
    )
    return { ok: true }
  } catch (erro) {
    await rm(destino, { recursive: true, force: true })
    return { ok: false, erro: `Não foi possível instalar as dependências do nó ${no.nome}.${detalhe(erro)}` }
  } finally {
    if (pasta_tmp) await rm(pasta_tmp, { recursive: true, force: true })
  }
}
