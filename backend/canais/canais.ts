// estudio-base · 1.2 · D5/D8 · Canais: criar, listar (com num_series), ler (com referências), editar
// (marca mesclada), excluir (409 com séries) e vincular referências estudadas.
// Erros: ErroOperacional com status 404 (canal inexistente), 409 (nome repetido ou canal com séries)
// e 400 (referência inexistente no vínculo: é dado inválido do pedido, não o recurso da URL).
// Datas em epoch ms, como os projetos (a coluna é TEXT; a leitura converte com Number).
import { type DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ErroOperacional } from './erros'
import type { CanalCriacao, CanalEdicao } from '../contratos/esquema_canal'
import {
  MARCA_PADRAO,
  type Canal,
  type CanalDetalhado,
  type CanalNaLista,
  type IdiomaCanal,
  type MarcaCanal,
  type ReferenciaDoCanal,
} from '../../compartilhado/contratos/canal'

// Minúsculas, sem acento (NFD sem diacríticos), sem espaços nas pontas e com espaços colapsados.
export function nome_chave(nome: string): string {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ')
}

function erro_nao_encontrado(): ErroOperacional {
  return new ErroOperacional('Canal não encontrado.', 'Verifique o ID do canal.', 404)
}

function erro_nome_repetido(nome: string): ErroOperacional {
  return new ErroOperacional(`Já existe um canal chamado "${nome}".`, 'Escolha outro nome para o canal.', 409)
}

function linha_para_canal(linha: Record<string, unknown>): Canal {
  return {
    id: linha.id as string,
    nome: linha.nome as string,
    publico: linha.publico as string,
    feito_para_criancas: Number(linha.feito_para_criancas) === 1,
    idioma: linha.idioma as IdiomaCanal,
    marca: { ...MARCA_PADRAO, ...(JSON.parse(linha.marca as string) as Partial<MarcaCanal>) },
    criado_em: Number(linha.criado_em),
    atualizado_em: Number(linha.atualizado_em),
  }
}

function assegurar_nome_livre(banco: DatabaseSync, nome: string, exceto_id: string | null): void {
  const existente = banco
    .prepare('SELECT id FROM canais WHERE nome_chave = ? AND id IS NOT ?')
    .get(nome_chave(nome), exceto_id) as { id: string } | undefined
  if (existente) throw erro_nome_repetido(nome)
}

function obter_linha(banco: DatabaseSync, id: string): Record<string, unknown> | undefined {
  return banco.prepare('SELECT * FROM canais WHERE id = ?').get(id) as Record<string, unknown> | undefined
}

export function criar_canal(banco: DatabaseSync, dados: CanalCriacao): Canal {
  const nome = dados.nome.trim()
  assegurar_nome_livre(banco, nome, null)
  const agora = Date.now()
  const id = randomUUID()
  const marca: MarcaCanal = { ...MARCA_PADRAO, ...dados.marca }
  banco.prepare(`
    INSERT INTO canais (id, nome, nome_chave, publico, feito_para_criancas, idioma, marca, criado_em, atualizado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    nome,
    nome_chave(nome),
    dados.publico ?? '',
    dados.feito_para_criancas ? 1 : 0,
    dados.idioma ?? 'pt',
    JSON.stringify(marca),
    agora,
    agora,
  )
  return linha_para_canal(obter_linha(banco, id)!)
}

// Mais recente primeiro (atualizado_em desc).
export function listar_canais(banco: DatabaseSync): CanalNaLista[] {
  const linhas = banco.prepare(`
    SELECT c.*, (SELECT COUNT(*) FROM projetos p WHERE p.canal_id = c.id) AS num_series
    FROM canais c
    ORDER BY CAST(c.atualizado_em AS INTEGER) DESC, c.nome
  `).all() as Record<string, unknown>[]
  return linhas.map((l) => ({ ...linha_para_canal(l), num_series: Number(l.num_series) }))
}

export function ler_canal(banco: DatabaseSync, id: string): CanalDetalhado | null {
  const linha = obter_linha(banco, id)
  if (!linha) return null
  const referencias = banco.prepare(`
    SELECT r.id, r.nome, r.idioma, r.estado
    FROM canal_referencias cr JOIN referencias r ON r.id = cr.referencia_id
    WHERE cr.canal_id = ?
    ORDER BY r.nome
  `).all(id) as unknown as ReferenciaDoCanal[]
  return { ...linha_para_canal(linha), referencias: referencias.map((r) => ({ ...r })) }
}

export function editar_canal(banco: DatabaseSync, id: string, dados: CanalEdicao): Canal {
  const linha = obter_linha(banco, id)
  if (!linha) throw erro_nao_encontrado()
  const atual = linha_para_canal(linha)
  const nome = dados.nome !== undefined ? dados.nome.trim() : atual.nome
  if (dados.nome !== undefined) assegurar_nome_livre(banco, nome, id)
  const marca: MarcaCanal = { ...atual.marca, ...dados.marca }
  banco.prepare(`
    UPDATE canais
    SET nome = ?, nome_chave = ?, publico = ?, feito_para_criancas = ?, idioma = ?, marca = ?, atualizado_em = ?
    WHERE id = ?
  `).run(
    nome,
    nome_chave(nome),
    dados.publico ?? atual.publico,
    (dados.feito_para_criancas ?? atual.feito_para_criancas) ? 1 : 0,
    dados.idioma ?? atual.idioma,
    JSON.stringify(marca),
    Math.max(Date.now(), atual.atualizado_em),
    id,
  )
  return linha_para_canal(obter_linha(banco, id)!)
}

// estudio-base · 1.4 · D7 · Pasta do canal no workspace (logo e, no futuro, outros arquivos da marca).
export function pasta_canal(workspace: string, id: string): string {
  return path.join(workspace, 'canais', id)
}

export type TipoLogo = 'png' | 'jpg' | 'webp'

// Tipo pela assinatura dos primeiros bytes (o Content-Type do pedido não é confiável).
export function detectar_tipo_logo(bytes: Buffer): TipoLogo | null {
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length >= 8 && PNG.every((b, i) => bytes[i] === b)) return 'png'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    return 'webp'
  }
  return null
}

// Grava `<workspace>/canais/<id>/logo.<ext>`, apaga o logo anterior (outra extensão) e guarda em
// `marca.logo` o caminho RELATIVO ao workspace (`canais/<id>/logo.<ext>`), para sobreviver à troca
// de workspace. Tipo não aceito → 400 e nada muda.
export function trocar_logo(banco: DatabaseSync, workspace: string, id: string, bytes: Buffer): Canal {
  const linha = obter_linha(banco, id)
  if (!linha) throw erro_nao_encontrado()
  const tipo = detectar_tipo_logo(bytes)
  if (!tipo) {
    throw new ErroOperacional(
      'Formato de logo não aceito.',
      'Envie uma imagem PNG, JPEG ou WebP de até 2 MB.',
      400,
    )
  }
  const pasta = pasta_canal(workspace, id)
  mkdirSync(pasta, { recursive: true })
  const nome = `logo.${tipo}`
  writeFileSync(path.join(pasta, nome), bytes)
  for (const f of readdirSync(pasta)) {
    if (f !== nome && /^logo\./.test(f)) rmSync(path.join(pasta, f), { force: true })
  }
  const atual = linha_para_canal(linha)
  const marca: MarcaCanal = { ...atual.marca, logo: `canais/${id}/${nome}` }
  banco.prepare('UPDATE canais SET marca = ?, atualizado_em = ? WHERE id = ?')
    .run(JSON.stringify(marca), Math.max(Date.now(), atual.atualizado_em), id)
  return linha_para_canal(obter_linha(banco, id)!)
}

// Caminho absoluto do logo atual, ou null se o canal não tem logo (ou o arquivo sumiu).
export function caminho_logo(banco: DatabaseSync, workspace: string, id: string): string | null {
  const linha = obter_linha(banco, id)
  if (!linha) throw erro_nao_encontrado()
  const logo = linha_para_canal(linha).marca.logo
  if (!logo) return null
  const absoluto = path.resolve(workspace, logo)
  return existsSync(absoluto) ? absoluto : null
}

// Com `workspace`, a pasta do canal (logo) sai junto.
export function excluir_canal(banco: DatabaseSync, id: string, workspace?: string): void {
  if (!obter_linha(banco, id)) throw erro_nao_encontrado()
  const { n } = banco.prepare('SELECT COUNT(*) AS n FROM projetos WHERE canal_id = ?').get(id) as { n: number }
  if (Number(n) > 0) {
    throw new ErroOperacional(
      'O canal ainda tem séries.',
      'Exclua ou mova as séries do canal antes de excluí-lo.',
      409,
    )
  }
  // O vínculo sai explicitamente (não depende de foreign_keys = ON).
  banco.prepare('DELETE FROM canal_referencias WHERE canal_id = ?').run(id)
  banco.prepare('DELETE FROM canais WHERE id = ?').run(id)
  if (workspace) rmSync(pasta_canal(workspace, id), { recursive: true, force: true })
}

// Substitui o vínculo inteiro. Id de referência inexistente → 400 (nada muda).
export function vincular_referencias(banco: DatabaseSync, id: string, ids: string[]): CanalDetalhado {
  if (!obter_linha(banco, id)) throw erro_nao_encontrado()
  const unicos = [...new Set(ids)]
  const existe = banco.prepare('SELECT 1 FROM referencias WHERE id = ?')
  const faltantes = unicos.filter((r) => !existe.get(r))
  if (faltantes.length > 0) {
    throw new ErroOperacional(
      `Referência não encontrada: ${faltantes.join(', ')}.`,
      'Escolha apenas referências que existem na tela Referências.',
      400,
    )
  }
  banco.exec('BEGIN')
  try {
    banco.prepare('DELETE FROM canal_referencias WHERE canal_id = ?').run(id)
    const inserir = banco.prepare('INSERT INTO canal_referencias (canal_id, referencia_id) VALUES (?, ?)')
    for (const r of unicos) inserir.run(id, r)
    banco.prepare('UPDATE canais SET atualizado_em = ? WHERE id = ?').run(Date.now(), id)
    banco.exec('COMMIT')
  } catch (e) {
    banco.exec('ROLLBACK')
    throw e
  }
  return ler_canal(banco, id)!
}
