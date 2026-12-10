// F1 · T-2 · CRUD de projetos (C-1): operações síncronas sobre SQLite.
// A validação da entrada é do contrato zod (T-1, `validar_projeto`);
// este módulo mapeia o objeto validado → INSERT/SELECT/UPDATE/DELETE.
// `enredo` é NULL na criação; é atualizado pelo módulo enredo (T-4).
// F2 · T-1 · `alias` é gerado automaticamente a partir do título (design D-3).
import { type DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { ProjetoCriacao } from './esquema_projeto'
import { VISUAIS } from '../modelos/visuais'
import { obter_modelo } from '../modelos/catalogo_modelos'
import { VOZ_NARRADOR_PADRAO } from '../../compartilhado/contratos/vozes_padrao'
import { assegurar_voz_narrador_livre } from '../personagens/personagens'
import { ErroOperacional } from '../nucleo/erros'

// Entrada de criar/atualizar: `modo_video` é opcional aqui (a API sempre o preenche pelo default do
// contrato); ausente = 'ken_burns' na criação e preserva o atual na atualização.
export type ProjetoEntrada = Omit<ProjetoCriacao, 'modo_video' | 'modelo_movimento' | 'fallback_ken_burns'> &
  Partial<Pick<ProjetoCriacao, 'modo_video' | 'modelo_movimento' | 'fallback_ken_burns'>> & {
    // estudio-base · 1.5 · D8 · opcional no módulo (a rota o exige); só vale na criação.
    canal_id?: string
  }

// resumo-fiel-documento · 1.2 · D1 · valores aceitos (o contrato Zod valida a entrada).
export type ModoDocumento = 'integral' | 'resumo' | 'inspiracao'
export type NivelResumo = 'essencial' | 'equilibrado' | 'detalhado'

export interface Projeto extends Omit<ProjetoCriacao, 'max_min_episodio' | 'modo_documento' | 'nivel_resumo' | 'visual'> {
  // projeto-visual · 1.2 · id do visual aplicado; null ou 'personalizado' = ajustado à mão.
  visual: string | null
  max_min_episodio: number
  modo_documento: ModoDocumento
  nivel_resumo: NivelResumo
  documento_nome: string | null
  documento_caracteres: number
  // documento-por-paginas · 1.5 · intervalo e total de páginas; nulos sem documento.
  documento_paginas_total: number | null
  documento_pagina_inicio: number | null
  documento_pagina_fim: number | null
  id: string
  alias: string
  enredo: string | null
  checkpoint: string | null
  // estudio-base · 1.5 · canal da série (null em projeto sem canal) e o nome dele (LEFT JOIN canais).
  canal_id: string | null
  canal_nome: string | null
  criado_em: number
  atualizado_em: number
}

// Slug em pt-BR: remove acentos, minúsculo, espaços → hífens, elimina caracteres
// que não são [a-z0-9-]. Ex.: "Minha Série Aventura" → "minha-serie-aventura".
export function slug(titulo: string): string {
  return titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
}

// Gera um alias único: tenta o slug direto; se já existe, acrescenta -2, -3, …
// `pasta_ocupada`: a pasta `projetos/<alias>` já existe no disco (por exemplo, de um banco antigo
// guardado como `.antigo-*`); conta como ocupada para a série nova não herdar mídia alheia.
export function gerar_alias(titulo: string, banco: DatabaseSync, pasta_ocupada: (alias: string) => boolean = () => false): string {
  const base = slug(titulo)
  let candidato = base
  let n = 2
  while (banco.prepare('SELECT 1 FROM projetos WHERE alias = ?').get(candidato) || pasta_ocupada(candidato)) {
    candidato = `${base}-${n++}`
  }
  return candidato
}

function mapear(linha: Record<string, unknown>): Projeto {
  return {
    id: linha.id as string,
    titulo: linha.titulo as string,
    descricao: linha.descricao as string,
    modelo: linha.modelo as string,
    estilo: linha.estilo as string | null,
    resolucao: linha.resolucao as '720p' | '1080p',
    duracao_cena_s: linha.duracao_cena_s as number,
    num_cenas: linha.num_cenas as number,
    alias: linha.alias as string,
    enredo: linha.enredo as string | null,
    // F3 · T-2.2 · Colunas da migration 007; fallback defensivo para linhas
    // escritas antes da migração (o DEFAULT do SQLite já cobre a maioria).
    modo_voz: (linha.modo_voz ?? 'narrado') as 'narrado' | 'personagens',
    voz_narrador: (linha.voz_narrador ?? VOZ_NARRADOR_PADRAO) as string,
    // video-ken-burns · coluna da migration 011 (DEFAULT 'ken_burns').
    modo_video: (linha.modo_video ?? 'ken_burns') as 'ken_burns' | 'movimento',
    // movimento-real-comfyui · D1 · colunas da migration 014 (DEFAULT 'ltx' e 1).
    modelo_movimento: (linha.modelo_movimento ?? 'ltx') as 'ltx' | 'wan',
    fallback_ken_burns: (linha.fallback_ken_burns ?? 1) === 1,
    // imagem-real-por-cena · D3 · coluna da migration 010 (nula até o checkpoint ser escolhido).
    checkpoint: (linha.checkpoint ?? null) as string | null,
    // episodios-e-documento · 2.1 · migration 015; o texto do documento nunca sai daqui.
    max_min_episodio: (linha.max_min_episodio ?? 5) as number,
    documento_nome: (linha.documento_nome ?? null) as string | null,
    documento_caracteres: (linha.documento_caracteres ?? 0) as number,
    // resumo-fiel-documento · 1.2 · colunas da migration 040.
    modo_documento: (linha.modo_documento ?? 'resumo') as ModoDocumento,
    nivel_resumo: (linha.nivel_resumo ?? 'equilibrado') as NivelResumo,
    documento_paginas_total: (linha.documento_paginas_total ?? null) as number | null,
    documento_pagina_inicio: (linha.documento_pagina_inicio ?? null) as number | null,
    documento_pagina_fim: (linha.documento_pagina_fim ?? null) as number | null,
    visual: (linha.visual ?? null) as string | null,
    canal_id: (linha.canal_id ?? null) as string | null,
    canal_nome: (linha.canal_nome ?? null) as string | null,
    criado_em: linha.criado_em as number,
    atualizado_em: linha.atualizado_em as number,
  }
}

// Campos do visual como o projeto os guarda (nomes de arquivo do catálogo; sem LoRA → estilo null).
function campos_do_visual(id: string) {
  const v = VISUAIS.find((x) => x.id === id)
  if (!v) return null
  return {
    checkpoint: obter_modelo(v.checkpoint).arquivo,
    estilo: v.lora ? obter_modelo(v.lora).arquivo : null,
    modo_video: v.modo_video,
    modelo_movimento: v.modelo_movimento ?? 'ltx',
  }
}

export function criar_projeto(banco: DatabaseSync, dados: ProjetoEntrada, pasta_ocupada?: (alias: string) => boolean): Projeto {
  const agora = Date.now()
  const id = randomUUID()
  const alias = gerar_alias(dados.titulo, banco, pasta_ocupada)
  const campos = dados.visual ? campos_do_visual(dados.visual) : null
  const visual = dados.visual ?? null
  const canal_id = dados.canal_id ?? null
  if (canal_id !== null && !banco.prepare('SELECT 1 FROM canais WHERE id = ?').get(canal_id)) {
    throw new ErroOperacional('Canal não encontrado.', 'Verifique o ID do canal.', 404)
  }
  banco.prepare(`
    INSERT INTO projetos
      (id, titulo, descricao, modelo, estilo, resolucao, duracao_cena_s, num_cenas,
       alias, enredo, modo_voz, voz_narrador, checkpoint, modo_video, modelo_movimento, fallback_ken_burns, max_min_episodio, modo_documento, nivel_resumo, visual, canal_id, criado_em, atualizado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    dados.titulo,
    dados.descricao,
    dados.modelo,
    campos ? campos.estilo : (dados.estilo ?? null),
    dados.resolucao,
    dados.duracao_cena_s,
    dados.num_cenas,
    alias,
    dados.modo_voz,
    dados.voz_narrador,
    campos ? campos.checkpoint : (dados.checkpoint ?? null),
    campos ? campos.modo_video : (dados.modo_video ?? 'ken_burns'),
    campos ? campos.modelo_movimento : (dados.modelo_movimento ?? 'ltx'),
    (dados.fallback_ken_burns ?? true) ? 1 : 0,
    dados.max_min_episodio ?? 5,
    dados.modo_documento ?? 'resumo',
    dados.nivel_resumo ?? 'equilibrado',
    visual,
    canal_id,
    agora,
    agora,
  )
  const resultado = obter_projeto(banco, id)
  if (!resultado) throw new Error('Projeto criado mas não encontrado no banco.')
  return resultado
}

// estudio-base · 1.5 · Leitura com o nome do canal (LEFT JOIN: projeto sem canal traz null).
const SELECT_PROJETO = `
  SELECT p.*, length(p.documento_historia) AS documento_caracteres, c.nome AS canal_nome
  FROM projetos p LEFT JOIN canais c ON c.id = p.canal_id`

export function obter_projeto(banco: DatabaseSync, id: string): Projeto | null {
  const linha = banco
    .prepare(`${SELECT_PROJETO} WHERE p.id = ?`)
    .get(id) as Record<string, unknown> | undefined
  return linha ? mapear(linha) : null
}

// `canal_id` presente = só as séries desse canal (GET /api/projetos?canal=<id>).
export function listar_projetos(banco: DatabaseSync, canal_id?: string): Projeto[] {
  const linhas = (canal_id === undefined
    ? banco.prepare(`${SELECT_PROJETO} ORDER BY p.criado_em DESC`).all()
    : banco.prepare(`${SELECT_PROJETO} WHERE p.canal_id = ? ORDER BY p.criado_em DESC`).all(canal_id)
  ) as Array<Record<string, unknown>>
  return linhas.map(mapear)
}

export function atualizar_projeto(
  banco: DatabaseSync,
  id: string,
  dados: ProjetoEntrada,
): Projeto | null {
  const existente = obter_projeto(banco, id)
  if (!existente) return null
  // voz-exclusiva-personagem · 2.1 · 409 se a voz nova do narrador já é de um personagem do projeto.
  if (dados.voz_narrador !== existente.voz_narrador) assegurar_voz_narrador_livre(banco, id, dados.voz_narrador)
  const agora = Date.now()
  const campos = dados.visual ? campos_do_visual(dados.visual) : null
  const estilo = campos ? campos.estilo : (dados.estilo ?? null)
  const checkpoint = campos ? campos.checkpoint : dados.checkpoint === undefined ? existente.checkpoint : dados.checkpoint
  const modo_video = campos ? campos.modo_video : (dados.modo_video ?? existente.modo_video)
  const modelo_movimento = campos ? campos.modelo_movimento : (dados.modelo_movimento ?? existente.modelo_movimento)
  let visual: string | null = dados.visual ?? existente.visual
  if (!campos && visual) {
    // Sem visual novo: campos diferentes dos do visual gravado = ajuste à mão.
    const g = campos_do_visual(visual)
    if (g && (g.checkpoint !== checkpoint || g.estilo !== estilo || g.modo_video !== modo_video || g.modelo_movimento !== modelo_movimento)) {
      visual = 'personalizado'
    }
  }
  banco.prepare(`
    UPDATE projetos SET
      titulo = ?, descricao = ?, modelo = ?, estilo = ?,
      resolucao = ?, duracao_cena_s = ?, num_cenas = ?,
      modo_voz = ?, voz_narrador = ?, checkpoint = ?, modo_video = ?,
      modelo_movimento = ?, fallback_ken_burns = ?, max_min_episodio = ?,
      modo_documento = ?, nivel_resumo = ?, visual = ?, atualizado_em = ?
    WHERE id = ?
  `).run(
    dados.titulo,
    dados.descricao,
    dados.modelo,
    estilo,
    dados.resolucao,
    dados.duracao_cena_s,
    dados.num_cenas,
    dados.modo_voz,
    dados.voz_narrador,
    // Campo ausente preserva o checkpoint atual; `null` explícito limpa.
    checkpoint,
    modo_video,
    modelo_movimento,
    (dados.fallback_ken_burns ?? existente.fallback_ken_burns) ? 1 : 0,
    dados.max_min_episodio ?? existente.max_min_episodio,
    dados.modo_documento ?? existente.modo_documento,
    dados.nivel_resumo ?? existente.nivel_resumo,
    visual,
    agora,
    id,
  )
  return obter_projeto(banco, id)
}

export function excluir_projeto(banco: DatabaseSync, id: string): void {
  // O banco apaga o resto em cascata (cenas, personagens, episódios, páginas, linhas do tempo, jobs...).
  banco.prepare('DELETE FROM projetos WHERE id = ?').run(id)
}
