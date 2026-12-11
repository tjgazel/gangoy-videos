// F0 · T-1 · Caminhos padrão dos espaços de trabalho.
// Em desenvolvimento o workspace fica na raiz do repositório (decisão do plano).
// A T-2 (workspace manager) vai substituir isto pela escolha do usuário.
import path from 'node:path'
import { config_padrao } from './config'

export function caminho_workspace_padrao(): string {
  return config_padrao().workspace_padrao
}

export function caminho_banco_padrao(): string {
  return path.join(caminho_workspace_padrao(), 'gangoy.sqlite')
}

// imagem-real-por-cena · 2.1 · Única fonte de `projetos/<alias>/cena_<n>` no backend.
export function pasta_projeto(workspace: string, alias: string): string {
  return path.join(workspace, 'projetos', alias)
}

export function pasta_cena(workspace: string, alias: string, ordem: number): string {
  return path.join(pasta_projeto(workspace, alias), `cena_${ordem}`)
}

// descobrir-canais · 1.3 · Única fonte de `radar/<tema_id>` (thumbnails e arquivos do tema do radar).
export function pasta_radar_tema(workspace: string, tema_id: string): string {
  return path.join(workspace, 'radar', tema_id)
}

// pacote-publicacao · 4.3 · Única fonte de `projetos/<alias>/episodio_<n>` (capa e outros arquivos do episódio).
export function pasta_episodio(workspace: string, alias: string, numero: number): string {
  return path.join(pasta_projeto(workspace, alias), `episodio_${numero}`)
}

// Única fonte de `<workspace>/tmp`: temporários do app (pip, restrição do pip) ficam aqui, nunca na pasta temporária do Windows.
export function pasta_tmp(workspace: string): string {
  return path.join(workspace, 'tmp')
}

// referencias-visuais · 3.2 (D4) · Única fonte de `projetos/<alias>/fichas/<ficha_id>` (candidatas e referência aprovada).
export function pasta_ficha(workspace: string, alias: string, ficha_id: string): string {
  return path.join(pasta_projeto(workspace, alias), 'fichas', ficha_id)
}
