// migrar-workspace · 1.1 (D1) · Ponteiro do workspace: `dados/workspace.json` aponta a pasta do workspace.
import fs from 'node:fs'
import path from 'node:path'

export interface PonteiroWorkspace {
  caminho: string
  apagar_origem?: string
}

const NOME_ARQUIVO = 'workspace.json'

export function ler_ponteiro(dir_dados: string): PonteiroWorkspace | null {
  try {
    const bruto: unknown = JSON.parse(fs.readFileSync(path.join(dir_dados, NOME_ARQUIVO), 'utf8'))
    if (typeof bruto !== 'object' || bruto === null) return null
    const { caminho, apagar_origem } = bruto as Record<string, unknown>
    if (typeof caminho !== 'string') return null
    return typeof apagar_origem === 'string' ? { caminho, apagar_origem } : { caminho }
  } catch {
    return null
  }
}

export function gravar_ponteiro(dir_dados: string, dados: PonteiroWorkspace): void {
  fs.mkdirSync(dir_dados, { recursive: true })
  const destino = path.join(dir_dados, NOME_ARQUIVO)
  const tmp = `${destino}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(dados), 'utf8')
  fs.renameSync(tmp, destino)
}
