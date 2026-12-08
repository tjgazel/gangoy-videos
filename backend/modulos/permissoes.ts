// permissao-na-origem · D2-D4 · Checagem única de gravação das ferramentas no workspace.
// As ferramentas (ffmpeg, Python) rodam como processos separados; se a pasta do app estiver com
// integridade Baixa no Windows, elas não conseguem gravar no workspace (integridade Média). A
// checagem faz o próprio executável gravar um arquivo de teste. O app nunca roda `icacls`: só
// mostra o comando para o usuário. Tudo é injetável: os testes usam fakes.
import { existsSync, rmSync } from 'node:fs'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { config_padrao } from '../config'
import { ErroOperacional } from './erros'

export type NomeFerramentaSonda = 'ffmpeg' | 'python'
export type EstadoPermissao = 'ok' | 'falhou' | 'nao_aplicavel'

export interface ResultadoPermissao {
  estado: EstadoPermissao
  mensagem: string
  sugestao?: string
}

export interface SaidaExecucao {
  codigo: number
  saida: string // stdout + stderr juntos
}

export interface DepsPermissoes {
  executar(binario: string, args: string[]): Promise<SaidaExecucao>
  plataforma: string
  binarios(): { ffmpeg: string | null; python: string | null }
  // Pasta do app (`process.cwd()` no desenvolvimento): é ela que recebe o rótulo de integridade.
  pasta_app: string
}

// -13 (EACCES) visto como inteiro sem sinal de 32 bits.
const CODIGO_NEGADO = 4294967283

// D4: falha de permissão = texto conhecido na saída, ou o código de acesso negado.
export function eh_falha_de_permissao(codigo: number, saida: string): boolean {
  if (codigo === CODIGO_NEGADO || codigo === -13) return true
  return /permission denied|access is denied|acesso negado|PermissionError/i.test(saida)
}

export const MENSAGEM_PERMISSAO =
  'A pasta do app está com integridade baixa no Windows e as ferramentas não conseguem gravar no workspace.'

// D3: comando que o usuário roda à mão como administrador (o app nunca o executa).
export function comando_manual(pasta_app: string): string {
  return `icacls "${pasta_app}" /setintegritylevel "(OI)(CI)M"`
}

// D3: sugestão única, usada na checagem, nos cards e nos jobs.
export function sugestao_manual(pasta_app: string): string {
  return `Em um PowerShell como administrador, rode: ${comando_manual(pasta_app)}`
}

// D4: reconhece "Permission denied" / "PermissionError" na saída de uma ferramenta e devolve o
// erro padronizado (mensagem + sugestão); qualquer outra saída devolve null.
export function erro_de_permissao(saida: string, pasta_app: string = config_padrao().raiz_app): ErroOperacional | null {
  if (!eh_falha_de_permissao(0, saida)) return null
  return new ErroOperacional(MENSAGEM_PERMISSAO, sugestao_manual(pasta_app))
}

// Usado pelos jobs: troca um erro de permissão (pelo texto) pelo erro padronizado; os demais passam.
export function converter_erro_permissao(erro: unknown): unknown {
  if (erro instanceof ErroOperacional && erro.mensagem === MENSAGEM_PERMISSAO) return erro
  const texto = erro instanceof ErroOperacional ? `${erro.mensagem} ${erro.sugestao}` : erro instanceof Error ? erro.message : ''
  return erro_de_permissao(texto) ?? erro
}

function arquivo_sonda(workspace: string, ferramenta: NomeFerramentaSonda): string {
  return path.join(workspace, ferramenta === 'ffmpeg' ? '.gangoy_sonda_ffmpeg.png' : '.gangoy_sonda_python.txt')
}

function args_sonda(ferramenta: NomeFerramentaSonda, arquivo: string): string[] {
  if (ferramenta === 'ffmpeg') {
    return ['-y', '-f', 'lavfi', '-i', 'color=c=black:s=16x16', '-frames:v', '1', arquivo]
  }
  return ['-c', `open(r'${arquivo}','w').write('ok')`]
}

function resumir(saida: string): string {
  const linhas = saida.trim().split(/\r?\n/).filter((l) => l.trim() !== '')
  const ultimas = linhas.slice(-2).join(' ').trim()
  return ultimas.length > 200 ? `${ultimas.slice(0, 200)}…` : ultimas
}

function apagar(arquivo: string): void {
  try {
    rmSync(arquivo, { force: true })
  } catch {
    /* temporário */
  }
}

function falha_de_permissao(deps: DepsPermissoes): ResultadoPermissao {
  return {
    estado: 'falhou',
    mensagem: MENSAGEM_PERMISSAO,
    sugestao: deps.plataforma === 'win32'
      ? sugestao_manual(deps.pasta_app)
      : 'Ajuste as permissões da pasta do workspace para o usuário atual.',
  }
}

function falha_geral(detalhe: string): ResultadoPermissao {
  return {
    estado: 'falhou',
    mensagem: `Falha ao gravar no workspace: ${detalhe}`,
    sugestao: 'Confira o espaço em disco e as permissões da pasta do workspace.',
  }
}

// D2: roda o ffmpeg instalado (ou o Python, se não houver ffmpeg) para gravar e apagar um arquivo
// de teste na raiz do workspace. Nunca roda `icacls` (exige administrador).
export async function verificar_gravacao(deps: DepsPermissoes, workspace: string): Promise<ResultadoPermissao> {
  const binarios = deps.binarios()
  const ferramenta: NomeFerramentaSonda | null = binarios.ffmpeg ? 'ffmpeg' : binarios.python ? 'python' : null
  if (!ferramenta) {
    return { estado: 'nao_aplicavel', mensagem: 'Nenhuma ferramenta instalada; nada a verificar.' }
  }
  const binario = binarios[ferramenta] as string
  const arquivo = arquivo_sonda(workspace, ferramenta)
  apagar(arquivo)
  try {
    const { codigo, saida } = await deps.executar(binario, args_sonda(ferramenta, arquivo))
    if (codigo === 0 && existsSync(arquivo)) return { estado: 'ok', mensagem: 'Grava no workspace.' }
    if (eh_falha_de_permissao(codigo, saida)) return falha_de_permissao(deps)
    const detalhe = resumir(saida) || (codigo === 0 ? 'o arquivo de teste não foi criado' : `código de saída ${codigo}`)
    return falha_geral(detalhe)
  } catch (erro) {
    const detalhe = erro instanceof Error ? erro.message : String(erro)
    return eh_falha_de_permissao(0, detalhe) ? falha_de_permissao(deps) : falha_geral(detalhe)
  } finally {
    apagar(arquivo)
  }
}

// Implementação real: `execFile` sem shell; nunca lança (erro vira código ≠ 0 com a saída).
export function deps_permissoes_reais(binarios: DepsPermissoes['binarios'], pasta_app: string = config_padrao().raiz_app): DepsPermissoes {
  return {
    plataforma: process.platform,
    pasta_app,
    binarios,
    executar: (binario, args) =>
      new Promise<SaidaExecucao>((resolve) => {
        execFile(binario, args, { windowsHide: true, timeout: 30_000 }, (erro, stdout, stderr) => {
          const saida = `${stdout ?? ''}\n${stderr ?? ''}`
          if (!erro) return resolve({ codigo: 0, saida })
          const code = (erro as { code?: unknown }).code
          resolve({ codigo: typeof code === 'number' ? code : 1, saida: `${saida}\n${erro.message}` })
        })
      }),
  }
}

// D2: cache curto por workspace; instalar, verificar e trocar de workspace ignoram o cache.
export const VALIDADE_CACHE_MS = 60_000

export interface VerificadorPermissoes {
  verificar(workspace: string, opcoes?: { ignorar_cache?: boolean }): Promise<ResultadoPermissao>
}

export function criar_verificador_permissoes(
  deps: DepsPermissoes,
  agora: () => number = () => Date.now(),
): VerificadorPermissoes {
  const cache = new Map<string, { em: number; resultado: ResultadoPermissao }>()
  return {
    async verificar(workspace, opcoes) {
      const guardado = cache.get(workspace)
      if (!opcoes?.ignorar_cache && guardado && agora() - guardado.em < VALIDADE_CACHE_MS) {
        return guardado.resultado
      }
      const resultado = await verificar_gravacao(deps, workspace)
      cache.set(workspace, { em: agora(), resultado })
      return resultado
    },
  }
}

// Sem processos: usado quando o servidor sobe sem `deps_permissoes` (testes).
export const deps_permissoes_inertes: DepsPermissoes = {
  plataforma: 'linux',
  pasta_app: '',
  binarios: () => ({ ffmpeg: null, python: null }),
  executar: () => Promise.reject(new Error('sonda desligada')),
}
