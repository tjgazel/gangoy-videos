// Cifra de segredos (credenciais de provedores) pela DPAPI do Windows (design D1).
// A cifra é injetável: os testes usam `cifra_falsa()` e nenhum deles chama o PowerShell,
// exceto o teste marcado só para Windows, que faz a volta completa com a DPAPI real.
import { execFile } from 'node:child_process'

export interface CifraSegredos {
  // Devolve o cifrado em base64.
  cifrar(texto: string): Promise<string>
  // Recebe o base64 devolvido por `cifrar` e devolve o texto original.
  decifrar(base64: string): Promise<string>
}

// Roda `binario args` sem shell, escreve `entrada` na entrada padrão e devolve o stdout.
export type ExecutarProcessoSegredos = (binario: string, args: string[], entrada: string) => Promise<string>

// Implementação real: `execFile` sem shell, janela escondida. O stderr não sobe no erro,
// porque pode ecoar a entrada (o segredo).
export const executar_processo_padrao: ExecutarProcessoSegredos = (binario, args, entrada) =>
  new Promise<string>((resolve, reject) => {
    const filho = execFile(
      binario,
      args,
      { windowsHide: true, maxBuffer: 1024 * 1024, timeout: 60_000 },
      (erro, stdout) => {
        if (erro) {
          reject(new Error(`processo terminou com falha (código ${String(erro.code ?? 'desconhecido')})`))
          return
        }
        resolve(String(stdout))
      },
    )
    filho.stdin?.on('error', () => {
      // O processo pode fechar a entrada antes de lermos tudo; o erro real vem no callback.
    })
    filho.stdin?.end(entrada, 'utf8')
  })

// Entrada e saída do PowerShell sempre em base64 (ASCII puro), para não depender da codepage
// do console. O script lê a entrada padrão inteira, aplica a DPAPI do usuário atual e escreve
// o resultado em base64 no stdout.
function script_dpapi(operacao: 'Protect' | 'Unprotect'): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$entrada = [Console]::In.ReadToEnd().Trim()',
    '$bytes = [Convert]::FromBase64String($entrada)',
    `$saida = [Security.Cryptography.ProtectedData]::${operacao}($bytes, $null, 'CurrentUser')`,
    '[Console]::Out.Write([Convert]::ToBase64String($saida))',
  ].join('; ')
}

function args_powershell(operacao: 'Protect' | 'Unprotect'): string[] {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script_dpapi(operacao)]
}

const BASE64_VALIDO = /^[A-Za-z0-9+/]+=*$/

// Cifra real pela DPAPI (escopo do usuário atual do Windows), num processo PowerShell.
export function criar_cifra_dpapi(executar: ExecutarProcessoSegredos = executar_processo_padrao): CifraSegredos {
  async function rodar(operacao: 'Protect' | 'Unprotect', entrada_base64: string, mensagem_erro: string): Promise<string> {
    let saida: string
    try {
      saida = await executar('powershell.exe', args_powershell(operacao), entrada_base64)
    } catch {
      // Não repassa a causa: a mensagem ou o stderr do processo podem conter o segredo.
      throw new Error(mensagem_erro)
    }
    const limpa = saida.trim()
    if (!limpa || !BASE64_VALIDO.test(limpa)) throw new Error(mensagem_erro)
    return limpa
  }

  return {
    async cifrar(texto) {
      const entrada = Buffer.from(texto, 'utf8').toString('base64')
      return rodar('Protect', entrada, 'Não foi possível cifrar a credencial com a proteção do Windows.')
    },
    async decifrar(base64) {
      const mensagem = 'Não foi possível decifrar a credencial com a proteção do Windows.'
      const entrada = base64.trim()
      if (!entrada || !BASE64_VALIDO.test(entrada)) throw new Error(mensagem)
      const saida = await rodar('Unprotect', entrada, mensagem)
      return Buffer.from(saida, 'base64').toString('utf8')
    },
  }
}

const PREFIXO_FALSO = 'falsa:'

// Cifra falsa e reversível para testes: prefixo + base64 do UTF-8 invertido.
// O cifrado nunca contém o texto puro.
export function cifra_falsa(): CifraSegredos {
  return {
    async cifrar(texto) {
      const base64 = Buffer.from(texto, 'utf8').toString('base64')
      return PREFIXO_FALSO + [...base64].reverse().join('')
    },
    async decifrar(cifrado) {
      if (!cifrado.startsWith(PREFIXO_FALSO)) throw new Error('Não foi possível decifrar a credencial.')
      const base64 = [...cifrado.slice(PREFIXO_FALSO.length)].reverse().join('')
      return Buffer.from(base64, 'base64').toString('utf8')
    },
  }
}
