// F1 · T-2 · CRUD de projetos (C-1): operações síncronas sobre SQLite.
// A validação da entrada é do contrato zod (T-1, `validar_projeto`);
// este módulo mapeia o objeto validado → INSERT/SELECT/UPDATE/DELETE.
// `enredo` é NULL na criação; é atualizado pelo módulo enredo (T-4).
// F2 · T-1 · `alias` é gerado automaticamente a partir do título (design D-3).
import { type DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { ProjetoCriacao } from './esquema_projeto'
import { VISUAIS } from '../modelos/visuais'
import { voz_narrador_padrao, VOZES_PADRAO, type IdiomaVozPadrao, type VozPadrao } from '../../compartilhado/contratos/vozes_padrao'
import { assegurar_voz_narrador_livre } from '../personagens/personagens'
import { ErroOperacional } from '../nucleo/erros'
import type { DadosFormato, FormatoDaSerie } from '../../compartilhado/contratos/formato'
import { criar_formatos, origem_apos_edicao } from '../formatos/formatos'
import { parsear_formato } from '../formatos/ler_formato'

// Entrada de criar/atualizar: `modo_video` é opcional aqui (a API sempre o preenche pelo default do
// contrato); ausente = 'ken_burns' na criação e preserva o atual na atualização.
export type ProjetoEntrada = Omit<ProjetoCriacao, 'modo_video' | 'modelo_movimento' | 'fallback_ken_burns'> &
  Partial<Pick<ProjetoCriacao, 'modo_video' | 'modelo_movimento' | 'fallback_ken_burns'>> & {
    // estudio-base · 1.5 · D8 · opcional no módulo (a rota o exige); só vale na criação.
    canal_id?: string
    // formatos · 2.1 · D5 · opcional no módulo (a rota o exige); ausente = o pronto Ficção.
    formato_id?: string
  }

// formatos · 2.1 · Edição: `formato` (dados completos) ou `recarregar_formato_id`, nunca os dois (a rota valida).
export type ProjetoEdicaoEntrada = ProjetoEntrada & { formato?: DadosFormato; recarregar_formato_id?: string }

const FORMATO_PADRAO_ID = 'pronto:ficcao'

// resumo-fiel-documento · 1.2 · D1 · valores aceitos (o contrato Zod valida a entrada).
export type ModoDocumento = 'integral' | 'resumo' | 'inspiracao'
export type NivelResumo = 'essencial' | 'equilibrado' | 'detalhado'

export interface Projeto extends Omit<ProjetoCriacao, 'modo_documento' | 'nivel_resumo' | 'visual' | 'voz_narrador'> {
  voz_narrador: string
  // vozes-ampliadas · 3.3 · idioma do canal da série (série sem canal conta como `pt`).
  canal_idioma: IdiomaVozPadrao
  // projeto-visual · 1.2 · id do visual aplicado; null ou 'personalizado' = ajustado à mão.
  visual: string | null
  // formatos · 2.1 · cópia do formato na série e o id de origem (nulo se o formato foi apagado).
  formato: FormatoDaSerie
  formato_origem_id: string | null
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
    resolucao: linha.resolucao as '720p' | '1080p',
    duracao_cena_s: linha.duracao_cena_s as number,
    num_cenas: linha.num_cenas as number,
    alias: linha.alias as string,
    enredo: linha.enredo as string | null,
    // F3 · T-2.2 · Colunas da migration 007; fallback defensivo para linhas
    // escritas antes da migração (o DEFAULT do SQLite já cobre a maioria).
    modo_voz: (linha.modo_voz ?? 'narrado') as 'narrado' | 'personagens',
    voz_narrador: linha.voz_narrador as string,
    // video-ken-burns · coluna da migration 011 (DEFAULT 'ken_burns').
    modo_video: (linha.modo_video ?? 'ken_burns') as 'ken_burns' | 'movimento',
    modelo_movimento: linha.modelo_movimento as 'wan',
    fallback_ken_burns: (linha.fallback_ken_burns ?? 1) === 1,
    // episodios-e-documento · 2.1 · migration 015; o texto do documento nunca sai daqui.
    formato: parsear_formato(linha.formato as string),
    formato_origem_id: (linha.formato_origem_id ?? null) as string | null,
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
    canal_idioma: linha.canal_idioma === 'en' ? 'en' : 'pt',
    criado_em: linha.criado_em as number,
    atualizado_em: linha.atualizado_em as number,
  }
}

// Campos do visual como o projeto os guarda: o modo de vídeo e o motor de movimento (Wan).
function campos_do_visual(id: string) {
  const v = VISUAIS.find((x) => x.id === id)
  if (!v) return null
  return {
    modo_video: v.modo_video,
    modelo_movimento: v.modelo_movimento ?? ('wan' as const),
  }
}

function idioma_do_canal(banco: DatabaseSync, canal_id: string | null): IdiomaVozPadrao {
  if (canal_id === null) return 'pt'
  const linha = banco.prepare('SELECT idioma FROM canais WHERE id = ?').get(canal_id) as { idioma?: string } | undefined
  return linha?.idioma === 'en' ? 'en' : 'pt'
}

function formato_existente(banco: DatabaseSync, id: string) {
  const f = criar_formatos({ banco }).obter(id)
  if (!f) throw new ErroOperacional('Formato não encontrado.', 'Escolha um formato da biblioteca.', 404)
  return f
}

// `lista_vozes` é injetável nos testes (a lista real ganha as vozes `en` na 5.2 de vozes-ampliadas).
export function criar_projeto(
  banco: DatabaseSync,
  dados: ProjetoEntrada,
  pasta_ocupada?: (alias: string) => boolean,
  lista_vozes: readonly VozPadrao[] = VOZES_PADRAO,
): Projeto {
  const agora = Date.now()
  const id = randomUUID()
  const alias = gerar_alias(dados.titulo, banco, pasta_ocupada)
  const campos = dados.visual ? campos_do_visual(dados.visual) : null
  const visual = dados.visual ?? null
  const canal_id = dados.canal_id ?? null
  // formatos · 2.1 · D5 · o servidor copia os dados do formato; inexistente = 404 e nada é criado.
  const formato = formato_existente(banco, dados.formato_id ?? FORMATO_PADRAO_ID)
  if (canal_id !== null && !banco.prepare('SELECT 1 FROM canais WHERE id = ?').get(canal_id)) {
    throw new ErroOperacional('Canal não encontrado.', 'Verifique o ID do canal.', 404)
  }
  // vozes-ampliadas · 3.3 · D7 · sem voz informada, a narradora padrão do idioma do canal.
  const voz_narrador = dados.voz_narrador ?? voz_narrador_padrao(idioma_do_canal(banco, canal_id), lista_vozes)
  banco.prepare(`
    INSERT INTO projetos
      (id, titulo, descricao, resolucao, duracao_cena_s, num_cenas,
       alias, enredo, modo_voz, voz_narrador, modo_video, modelo_movimento, fallback_ken_burns, formato, formato_origem_id, modo_documento, nivel_resumo, visual, canal_id, criado_em, atualizado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    dados.titulo,
    dados.descricao,
    dados.resolucao,
    dados.duracao_cena_s,
    dados.num_cenas,
    alias,
    dados.modo_voz,
    voz_narrador,
    campos ? campos.modo_video : (dados.modo_video ?? 'ken_burns'),
    campos ? campos.modelo_movimento : (dados.modelo_movimento ?? 'wan'),
    (dados.fallback_ken_burns ?? true) ? 1 : 0,
    JSON.stringify({ dados: formato.dados, origem_campos: formato.origem_campos }),
    formato.id,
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
  SELECT p.*, length(p.documento_historia) AS documento_caracteres, c.nome AS canal_nome, c.idioma AS canal_idioma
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

// formatos · 2.1 · D5 · Sem campo de formato mantém a cópia; `formato` grava os dados (campos mudados viram `voce`);
// `recarregar_formato_id` copia de novo e troca `formato_origem_id`.
function formato_da_edicao(banco: DatabaseSync, atual: Projeto, dados: ProjetoEdicaoEntrada) {
  if (dados.recarregar_formato_id !== undefined) {
    const f = formato_existente(banco, dados.recarregar_formato_id)
    return { valor: { dados: f.dados, origem_campos: f.origem_campos }, origem_id: f.id }
  }
  if (dados.formato !== undefined) {
    const origem_campos = origem_apos_edicao(atual.formato.dados, atual.formato.origem_campos, dados.formato)
    return { valor: { dados: dados.formato, origem_campos }, origem_id: atual.formato_origem_id }
  }
  return { valor: atual.formato, origem_id: atual.formato_origem_id }
}

export function atualizar_projeto(
  banco: DatabaseSync,
  id: string,
  dados: ProjetoEdicaoEntrada,
): Projeto | null {
  const existente = obter_projeto(banco, id)
  if (!existente) return null
  // voz-exclusiva-personagem · 2.1 · 409 se a voz nova do narrador já é de um personagem do projeto.
  const voz_narrador = dados.voz_narrador ?? existente.voz_narrador
  if (voz_narrador !== existente.voz_narrador) assegurar_voz_narrador_livre(banco, id, voz_narrador)
  const formato_novo = formato_da_edicao(banco, existente, dados)
  const agora = Date.now()
  const campos = dados.visual ? campos_do_visual(dados.visual) : null
  const modo_video = campos ? campos.modo_video : (dados.modo_video ?? existente.modo_video)
  const modelo_movimento = campos ? campos.modelo_movimento : (dados.modelo_movimento ?? existente.modelo_movimento)
  let visual: string | null = dados.visual ?? existente.visual
  if (!campos && visual) {
    // Sem visual novo: campos diferentes dos do visual gravado = ajuste à mão.
    const g = campos_do_visual(visual)
    if (g && (g.modo_video !== modo_video || g.modelo_movimento !== modelo_movimento)) {
      visual = 'personalizado'
    }
  }
  banco.prepare(`
    UPDATE projetos SET
      titulo = ?, descricao = ?,
      resolucao = ?, duracao_cena_s = ?, num_cenas = ?,
      modo_voz = ?, voz_narrador = ?, modo_video = ?,
      modelo_movimento = ?, fallback_ken_burns = ?, formato = ?, formato_origem_id = ?,
      modo_documento = ?, nivel_resumo = ?, visual = ?, atualizado_em = ?
    WHERE id = ?
  `).run(
    dados.titulo,
    dados.descricao,
    dados.resolucao,
    dados.duracao_cena_s,
    dados.num_cenas,
    dados.modo_voz,
    voz_narrador,
    modo_video,
    modelo_movimento,
    (dados.fallback_ken_burns ?? existente.fallback_ken_burns) ? 1 : 0,
    JSON.stringify(formato_novo.valor),
    formato_novo.origem_id,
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
