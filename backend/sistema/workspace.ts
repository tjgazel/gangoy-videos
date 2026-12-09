// F0 · T-7 · Workspace manager (C-2): cria a estrutura do workspace escolhido
// (projetos/, logs/ e gangoy.sqlite) e registra o primeiro uso, para o app não
// perguntar de novo ao reiniciar.
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { abrir_banco, definir_config, obter_config } from '../nucleo/banco'
import { ErroOperacional } from '../nucleo/erros'

// Chaves da tabela `config` (mesma que o tema usa).
export const CHAVE_CAMINHO = 'workspace_caminho'
export const CHAVE_PRIMEIRO_USO = 'primeiro_uso'

export interface EstadoWorkspace {
  pronto: boolean
  caminho: string | null
  // Pré-seleção do diálogo de primeiro uso (raiz em dev).
  sugestao: string
}

// Cria (idempotente) a estrutura do workspace: pastas + banco local.
export function criar_estrutura(caminho_workspace: string): void {
  mkdirSync(path.join(caminho_workspace, 'projetos'), { recursive: true })
  mkdirSync(path.join(caminho_workspace, 'logs'), { recursive: true })
  const banco = abrir_banco(path.join(caminho_workspace, 'gangoy.sqlite'))
  banco.close()
}

// estado.pronto = primeiro uso confirmado E o diretório ainda existe
// (se o usuário apagar a pasta, o app pergunta de novo com a última escolha).
export function estado_workspace(banco: DatabaseSync, sugestao: string): EstadoWorkspace {
  const caminho = obter_config(banco, CHAVE_CAMINHO)
  const confirmado = obter_config(banco, CHAVE_PRIMEIRO_USO) === 'true'
  const pronto = confirmado && caminho !== null && existsSync(caminho)
  return { pronto, caminho, sugestao }
}

// Confirma a escolha: garante a estrutura e grava o primeiro uso no banco do app.
export function confirmar_workspace(banco: DatabaseSync, caminho: string): void {
  criar_estrutura(caminho)
  definir_config(banco, CHAVE_CAMINHO, caminho)
  definir_config(banco, CHAVE_PRIMEIRO_USO, 'true')
}

// migrar-workspace · 3.1 (D4) · Primeiro uso com ponteiro: leva o banco aberto para o workspace.
// Recusa (409) se o destino já tem gangoy.sqlite; senão cria a estrutura, copia com VACUUM INTO
// e grava o primeiro uso no banco copiado e no aberto. Quem chama grava o ponteiro.
export function levar_banco_ao_workspace(banco: DatabaseSync, caminho: string): void {
  const arquivo = path.join(caminho, 'gangoy.sqlite')
  if (existsSync(arquivo)) {
    throw new ErroOperacional(
      'A pasta escolhida já tem um banco gangoy.sqlite.',
      'Use "Abrir workspace existente" para usar essa pasta, ou escolha outra pasta vazia.',
      409,
    )
  }
  mkdirSync(path.join(caminho, 'projetos'), { recursive: true })
  mkdirSync(path.join(caminho, 'logs'), { recursive: true })
  banco.exec(`VACUUM INTO '${arquivo.replaceAll("'", "''")}'`)
  const copia = new DatabaseSync(arquivo)
  try {
    definir_config(copia, CHAVE_CAMINHO, caminho)
    definir_config(copia, CHAVE_PRIMEIRO_USO, 'true')
  } finally {
    copia.close()
  }
  definir_config(banco, CHAVE_CAMINHO, caminho)
  definir_config(banco, CHAVE_PRIMEIRO_USO, 'true')
}
