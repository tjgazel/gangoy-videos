// migrar-workspace · 3.2 (D5, D6) · Mover e abrir workspace, sem HTTP.
// As funções devolvem o ponteiro novo para o chamador gravar (ou lançam ErroOperacional).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { definir_config } from '../nucleo/banco'
import { ErroOperacional } from '../nucleo/erros'

const NOME_BANCO = 'gangoy.sqlite'

export interface DepsMover {
  // Conferência da cópia; lança se o destino divergir da origem (injetável para teste).
  conferir?: (banco_origem: DatabaseSync, origem: string, destino: string) => void
}

export interface PonteiroMovido {
  caminho: string
  apagar_origem: string
}

// Número de arquivos e soma de bytes de uma pasta, recursivamente (0/0 se não existir).
export function medir_pasta(dir: string): { arquivos: number; bytes: number } {
  const total = { arquivos: 0, bytes: 0 }
  if (!existsSync(dir)) return total
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const caminho = path.join(dir, item.name)
    if (item.isDirectory()) {
      const sub = medir_pasta(caminho)
      total.arquivos += sub.arquivos
      total.bytes += sub.bytes
    } else if (item.isFile()) {
      total.arquivos += 1
      total.bytes += statSync(caminho).size
    }
  }
  return total
}

function contar_projetos(banco: DatabaseSync): number {
  return (banco.prepare('SELECT COUNT(*) AS n FROM projetos').get() as { n: number }).n
}

function integridade_ok(banco: DatabaseSync): boolean {
  const linha = banco.prepare('PRAGMA integrity_check').get() as Record<string, unknown> | undefined
  return linha !== undefined && Object.values(linha)[0] === 'ok'
}

// Conferência padrão (D5): integrity_check, número de projetos e arquivos/bytes de projetos/.
export function conferir_copia(banco_origem: DatabaseSync, origem: string, destino: string): void {
  const novo = new DatabaseSync(path.join(destino, NOME_BANCO), { readOnly: true })
  try {
    if (!integridade_ok(novo)) throw new Error('o banco copiado não passou no integrity_check')
    const n_origem = contar_projetos(banco_origem)
    const n_destino = contar_projetos(novo)
    if (n_origem !== n_destino) {
      throw new Error(`a cópia tem ${n_destino} projetos, e a origem tem ${n_origem}`)
    }
  } finally {
    novo.close()
  }
  const a = medir_pasta(path.join(origem, 'projetos'))
  const b = medir_pasta(path.join(destino, 'projetos'))
  if (a.arquivos !== b.arquivos || a.bytes !== b.bytes) {
    throw new Error(
      `a cópia tem ${b.arquivos} arquivos (${b.bytes} bytes), e a origem tem ${a.arquivos} (${a.bytes} bytes)`,
    )
  }
}

function sql_texto(valor: string): string {
  return `'${valor.replaceAll("'", "''")}'`
}

function esta_dentro(filho: string, pai: string): boolean {
  const rel = path.relative(path.resolve(pai), path.resolve(filho))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

// Recusa (409) destino ocupado, que é arquivo ou que fica dentro da origem.
function exigir_destino_livre(origem: string, destino: string): void {
  if (esta_dentro(destino, origem)) {
    throw new ErroOperacional(
      'O destino fica dentro do workspace atual.',
      'Escolha uma pasta vazia fora do workspace atual.',
      409,
    )
  }
  if (!existsSync(destino)) return
  const ocupado = !statSync(destino).isDirectory() || readdirSync(destino).length > 0
  if (ocupado) {
    throw new ErroOperacional(
      'A pasta de destino não está vazia.',
      'Escolha uma pasta vazia ou que ainda não exista. Para usar um workspace que já existe, use "Abrir workspace existente".',
      409,
    )
  }
}

// D5: copia banco (VACUUM INTO) e projetos/, confere e ajusta o banco novo.
// Em falha, apaga a cópia e relança. A origem fica intacta (é apagada no boot seguinte).
export function mover_workspace(
  banco: DatabaseSync,
  origem: string,
  destino: string,
  deps: DepsMover = {},
): PonteiroMovido {
  exigir_destino_livre(origem, destino)
  const existia = existsSync(destino)
  mkdirSync(destino, { recursive: true })
  const conferir = deps.conferir ?? conferir_copia
  try {
    banco.exec(`VACUUM INTO ${sql_texto(path.join(destino, NOME_BANCO))}`)
    const projetos_origem = path.join(origem, 'projetos')
    if (existsSync(projetos_origem)) {
      cpSync(projetos_origem, path.join(destino, 'projetos'), { recursive: true })
    }
    mkdirSync(path.join(destino, 'logs'), { recursive: true })
    conferir(banco, origem, destino)
    ajustar_banco_destino(origem, destino)
  } catch (erro) {
    rmSync(destino, { recursive: true, force: true })
    if (existia) mkdirSync(destino, { recursive: true })
    const detalhe = erro instanceof Error ? erro.message : String(erro)
    throw new ErroOperacional(
      `Não foi possível mover o workspace: ${detalhe}.`,
      'A cópia foi apagada e o workspace atual continua em uso. Confira o espaço livre e a permissão de escrita no destino e tente de novo.',
      500,
    )
  }
  return { caminho: destino, apagar_origem: origem }
}

// Troca o caminho antigo pelo novo em jobs.parametros (forma escapada do JSON e com "/")
// e grava workspace_caminho = destino.
function ajustar_banco_destino(origem: string, destino: string): void {
  const novo = new DatabaseSync(path.join(destino, NOME_BANCO))
  try {
    const json = (c: string) => c.replaceAll('\\', '\\\\')
    const barra = (c: string) => c.replaceAll('\\', '/')
    novo
      .prepare(
        'UPDATE jobs SET parametros = REPLACE(REPLACE(parametros, ?, ?), ?, ?) WHERE parametros IS NOT NULL',
      )
      .run(json(origem), json(destino), barra(origem), barra(destino))
    definir_config(novo, 'workspace_caminho', destino)
  } finally {
    novo.close()
  }
}

function recusar_existente(mensagem: string): never {
  throw new ErroOperacional(
    mensagem,
    `Escolha a pasta de um workspace do Gangoy (a que tem ${NOME_BANCO} e as pastas projetos/ e logs/).`,
    422,
  )
}

// D6: exige gangoy.sqlite com a tabela projetos e integrity_check ok (aberto só leitura).
export function validar_workspace_existente(caminho: string): void {
  const arquivo = path.join(caminho, NOME_BANCO)
  if (!existsSync(arquivo) || !statSync(arquivo).isFile()) {
    recusar_existente(`A pasta não tem o banco ${NOME_BANCO}.`)
  }
  let banco: DatabaseSync | undefined
  try {
    banco = new DatabaseSync(arquivo, { readOnly: true })
    const tabela = banco
      .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'projetos'")
      .get()
    if (!tabela) recusar_existente(`O banco ${NOME_BANCO} não tem a tabela projetos.`)
    if (!integridade_ok(banco)) recusar_existente(`O banco ${NOME_BANCO} não passou no integrity_check.`)
  } catch (erro) {
    if (erro instanceof ErroOperacional) throw erro
    recusar_existente(`Não foi possível ler o banco ${NOME_BANCO}.`)
  } finally {
    banco?.close()
  }
}

// D6: não copia nem apaga nada; devolve o ponteiro novo.
export function abrir_workspace(caminho: string): { caminho: string } {
  validar_workspace_existente(caminho)
  return { caminho }
}
