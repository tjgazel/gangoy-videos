// F1 · T-3 · CRUD de personagens (C-2): operações sobre SQLite.
// `seed` é determinístico (DT-2): hex(sha256(projeto_id + ":" + nome)) —
// calculado pelo servidor, nunca vem do cliente.
// UNIQUE(projeto_id, nome) impede nomes duplicados no mesmo projeto;
// a violação lança SqliteError (code SQLITE_CONSTRAINT_UNIQUE) → 409 na rota.
import { createHash, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { PersonagemCriacao, PersonagemEdicao } from './esquema_personagem'
import { ErroOperacional } from '../nucleo/erros'
import { hash_par, par_desatualizado } from '../traducao/pares_traducao'
import type { FaixaEtaria } from '../voz/voz'
import type { ReferenciaFicha } from '../../compartilhado/contratos/personagem'
import { ler_referencia } from './referencia_ficha'

export type TipoFicha = 'personagem' | 'objeto' | 'cenario'

export function so_personagens<T extends { tipo: TipoFicha }>(lista: T[]): T[] {
  return lista.filter((p) => p.tipo === 'personagem')
}

export interface Personagem {
  id: string
  projeto_id: string
  nome: string
  descricao_visual: string
  seed: string
  // F3 · T-3.1 · Voz própria do personagem (spec personagens); nula quando
  // criado sem voz (falante do modo 'narrado').
  voz: string | null
  // projetos-e-cast · gênero (define a voz) e origem (quem criou; imutável).
  genero: 'feminino' | 'masculino' | null
  // Migration 029 · tipo da ficha; objeto/cenário não têm gênero nem voz.
  tipo: TipoFicha
  // Migration 030 · faixa etária (nula = adulto); objeto/cenário ficam sem faixa.
  faixa_etaria: FaixaEtaria | null
  origem: 'usuario' | 'modelo'
  criado_em: number
  // Migration 026 · lado inglês do par `descricao_visual`/`descricao_visual_en`.
  descricao_visual_en: string | null
  traducao_desatualizada: boolean
  // referencias-visuais · 3.2 · Referência aprovada e candidatas da ficha (só leitura; vem do banco).
  referencia: ReferenciaFicha
}

// DT-2: seed = hex(sha256(projeto_id + ":" + nome)); função pura e determinística.
export function computar_seed(projeto_id: string, nome: string): string {
  return createHash('sha256').update(`${projeto_id}:${nome}`).digest('hex')
}

// `visual` é o visual da série; ausente, é lido do projeto da ficha.
function mapear(banco: DatabaseSync, linha: Record<string, unknown>, visual?: string | null): Personagem {
  const visual_serie = visual !== undefined ? visual : visual_do_projeto(banco, linha.projeto_id as string)
  return {
    id: linha.id as string,
    projeto_id: linha.projeto_id as string,
    nome: linha.nome as string,
    descricao_visual: linha.descricao_visual as string,
    seed: linha.seed as string,
    voz: linha.voz as string | null,
    genero: (linha.genero as 'feminino' | 'masculino' | null) ?? null,
    tipo: ((linha.tipo as TipoFicha | undefined) ?? 'personagem'),
    faixa_etaria: (linha.faixa_etaria as FaixaEtaria | null | undefined) ?? null,
    origem: linha.origem as 'usuario' | 'modelo',
    criado_em: linha.criado_em as number,
    descricao_visual_en: (linha.descricao_visual_en as string | null) ?? null,
    traducao_desatualizada: par_desatualizado(
      linha.descricao_visual as string,
      (linha.descricao_visual_en as string | null) ?? null,
      (linha.sinc_visual as string | null) ?? null,
    ),
    referencia: ler_referencia(banco, linha, visual_serie),
  }
}

function visual_do_projeto(banco: DatabaseSync, projeto_id: string): string | null {
  const l = banco.prepare('SELECT visual FROM projetos WHERE id = ?').get(projeto_id) as { visual: string | null } | undefined
  return l?.visual ?? null
}

// Marca o par visual do personagem como em dia (grava o hash dos dois lados atuais).
export function gravar_sinc_personagem(banco: DatabaseSync, id: string): void {
  const l = banco.prepare('SELECT descricao_visual, descricao_visual_en FROM personagens WHERE id = ?').get(id) as
    | { descricao_visual: string; descricao_visual_en: string | null }
    | undefined
  if (!l) return
  banco
    .prepare('UPDATE personagens SET sinc_visual = ? WHERE id = ?')
    .run(hash_par(l.descricao_visual, l.descricao_visual_en), id)
}

// Cria o personagem; lança SqliteError (SQLITE_CONSTRAINT_UNIQUE) quando o
// nome já existe no projeto — a rota converte em 409 com mensagem em pt-BR.
export function criar_personagem(
  banco: DatabaseSync,
  projeto_id: string,
  dados: PersonagemCriacao,
): Personagem {
  const id = randomUUID()
  const seed = computar_seed(projeto_id, dados.nome)
  const agora = Date.now()
  const tipo: TipoFicha = dados.tipo ?? 'personagem'
  const eh_personagem = tipo === 'personagem'
  // voz-exclusiva-personagem · 2.1 · A voz de quem nasce também precisa estar livre no projeto.
  if (eh_personagem && dados.voz?.trim()) assegurar_voz_livre(banco, projeto_id, id, dados.voz)
  banco.prepare(`
    INSERT INTO personagens (id, projeto_id, nome, descricao_visual, voz, genero, tipo, faixa_etaria, seed, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, projeto_id, dados.nome, dados.descricao_visual, eh_personagem ? dados.voz ?? null : null, eh_personagem ? dados.genero ?? null : null, tipo, eh_personagem ? dados.faixa_etaria ?? null : null, seed, agora)
  const resultado = obter_personagem(banco, projeto_id, id)
  if (!resultado) throw new Error('Personagem criado mas não encontrado.')
  return resultado
}

export function obter_personagem(
  banco: DatabaseSync,
  projeto_id: string,
  id: string,
): Personagem | null {
  const linha = banco
    .prepare('SELECT * FROM personagens WHERE projeto_id = ? AND id = ?')
    .get(projeto_id, id) as Record<string, unknown> | undefined
  return linha ? mapear(banco, linha) : null
}

export function listar_personagens(banco: DatabaseSync, projeto_id: string): Personagem[] {
  const linhas = banco
    .prepare('SELECT * FROM personagens WHERE projeto_id = ? ORDER BY criado_em')
    .all(projeto_id) as Array<Record<string, unknown>>
  const visual = visual_do_projeto(banco, projeto_id)
  return linhas.map((l) => mapear(banco, l, visual))
}

// voz-exclusiva-personagem · 2.1 · D3 · No mesmo projeto a voz é exclusiva: nenhum personagem usa a
// voz de outro nem a do narrador (gênero e faixa não são checados na troca manual). Ids comparados
// como gravados (`voxcpm/<id>`), sem espaços nas pontas. Projetos diferentes podem repetir a voz.
export function assegurar_voz_livre(
  banco: DatabaseSync,
  projeto_id: string,
  personagem_id: string,
  voz: string,
): void {
  const alvo = voz.trim()
  // vozes-automaticas · 1.4 (D8): a voz gerada para uma série só serve a ela.
  const serie_da_voz = alvo.startsWith('voxcpm/')
    ? (banco.prepare('SELECT projeto_id FROM vozes_locais WHERE id = ?').get(alvo.slice('voxcpm/'.length)) as { projeto_id: string | null } | undefined)
    : undefined
  if (serie_da_voz?.projeto_id && serie_da_voz.projeto_id !== projeto_id) {
    throw new ErroOperacional(
      'Esta voz foi criada para outra série.',
      'Escolha outra voz ou crie uma nova para este personagem.',
      400,
    )
  }
  const dono = banco
    .prepare('SELECT nome FROM personagens WHERE projeto_id = ? AND id <> ? AND trim(voz) = ? ORDER BY criado_em LIMIT 1')
    .get(projeto_id, personagem_id, alvo) as { nome: string } | undefined
  if (dono) {
    throw new ErroOperacional(
      `A voz já é de ${dono.nome} neste projeto.`,
      'Escolha outra voz ou crie uma nova para este personagem.',
      409,
    )
  }
  const projeto = banco.prepare('SELECT voz_narrador FROM projetos WHERE id = ?').get(projeto_id) as
    | { voz_narrador: string | null }
    | undefined
  if ((projeto?.voz_narrador ?? '').trim() === alvo) {
    throw new ErroOperacional(
      'A voz já é do narrador deste projeto.',
      'Escolha outra voz ou crie uma nova para este personagem.',
      409,
    )
  }
}

// voz-exclusiva-personagem · 2.1 · A voz nova do narrador não pode ser a de um personagem do projeto.
export function assegurar_voz_narrador_livre(banco: DatabaseSync, projeto_id: string, voz: string): void {
  const dono = banco
    .prepare('SELECT nome FROM personagens WHERE projeto_id = ? AND trim(voz) = ? ORDER BY criado_em LIMIT 1')
    .get(projeto_id, voz.trim()) as { nome: string } | undefined
  if (dono) {
    throw new ErroOperacional(
      `A voz já é de ${dono.nome} neste projeto.`,
      'Escolha outra voz para o narrador ou troque a voz do personagem.',
      409,
    )
  }
}

// F3 · T-3.1 · Atualiza a voz do personagem (spec personagens "Atualização da
// voz do personagem"); `voz` já validado pelo contrato (string não vazia).
// Devolve o personagem relido; null se não existir no projeto (rota → 404).
export function atualizar_voz_personagem(
  banco: DatabaseSync,
  projeto_id: string,
  personagem_id: string,
  voz: string,
): Personagem | null {
  const existente = obter_personagem(banco, projeto_id, personagem_id)
  if (!existente) return null
  assegurar_voz_livre(banco, projeto_id, personagem_id, voz)
  banco
    .prepare('UPDATE personagens SET voz = ? WHERE projeto_id = ? AND id = ?')
    .run(voz, projeto_id, personagem_id)
  return obter_personagem(banco, projeto_id, personagem_id)
}

export function excluir_personagem(banco: DatabaseSync, projeto_id: string, id: string): void {
  banco.prepare('DELETE FROM personagens WHERE projeto_id = ? AND id = ?').run(projeto_id, id)
}

// projetos-e-cast · T-5.1 · D-5: edição parcial por id. Renomear preserva o seed e troca
// `cenas.falante` do nome antigo pelo novo na mesma transação (a voz continua resolvendo).
// Devolve null se o id não existe; lança ErroOperacional 409 se o nome (trim, sem caixa) é de outro.
export function editar_personagem(
  banco: DatabaseSync,
  id: string,
  dados: PersonagemEdicao,
): Personagem | null {
  const linha = banco.prepare('SELECT * FROM personagens WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined
  if (!linha) return null
  const atual = mapear(banco, linha)
  const nome = dados.nome ?? atual.nome
  if (dados.nome !== undefined) {
    const outro = banco
      .prepare('SELECT 1 AS x FROM personagens WHERE projeto_id = ? AND id <> ? AND lower(trim(nome)) = lower(?)')
      .get(atual.projeto_id, id, nome.trim())
    if (outro) {
      throw new ErroOperacional(
        `Já existe um personagem com o nome "${nome}" neste projeto.`,
        'Escolha outro nome para o personagem.',
        409,
      )
    }
  }
  if (typeof dados.voz === 'string' && dados.voz.trim() !== '' && dados.voz.trim() !== (atual.voz ?? '').trim()) {
    assegurar_voz_livre(banco, atual.projeto_id, id, dados.voz)
  }
  banco.exec('BEGIN')
  try {
    banco
      .prepare('UPDATE personagens SET nome = ?, descricao_visual = ?, descricao_visual_en = ?, genero = ?, voz = ?, faixa_etaria = ? WHERE id = ?')
      .run(
        nome,
        dados.descricao_visual ?? atual.descricao_visual,
        dados.descricao_visual_en !== undefined ? dados.descricao_visual_en : atual.descricao_visual_en,
        dados.genero !== undefined ? dados.genero : atual.genero,
        dados.voz !== undefined ? dados.voz : atual.voz,
        atual.tipo !== 'personagem' ? null : dados.faixa_etaria !== undefined ? dados.faixa_etaria : atual.faixa_etaria,
        id,
      )
    if (nome !== atual.nome) {
      banco
        .prepare('UPDATE cenas SET falante = ? WHERE projeto_id = ? AND falante = ?')
        .run(nome, atual.projeto_id, atual.nome)
    }
    banco.exec('COMMIT')
  } catch (erro) {
    banco.exec('ROLLBACK')
    throw erro
  }
  return obter_personagem(banco, atual.projeto_id, id)
}

// projetos-e-cast · D-5 · Escritas do enredo no cast. Sem transação própria: o chamador (gerar_enredo)
// já está dentro do BEGIN/COMMIT.
export interface DadosPersonagemDoModelo {
  nome: string
  descricao_visual: string
  // Lado inglês da ficha (opcional); com ele, o par fica sincronizado.
  descricao_visual_en?: string | null
  genero: 'feminino' | 'masculino' | null
  voz: string | null
  tipo?: TipoFicha
  faixa_etaria?: FaixaEtaria | null
}

// Cria um personagem sugerido pelo modelo (`origem: 'modelo'`, imutável a partir daí).
export function inserir_personagem_do_modelo(
  banco: DatabaseSync,
  projeto_id: string,
  dados: DadosPersonagemDoModelo,
): void {
  const id = randomUUID()
  banco.prepare(`
    INSERT INTO personagens (id, projeto_id, nome, descricao_visual, descricao_visual_en, voz, genero, tipo, faixa_etaria, origem, seed, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'modelo', ?, ?)
  `).run(
    id, projeto_id, dados.nome, dados.descricao_visual, dados.descricao_visual_en ?? null, dados.voz, dados.genero, dados.tipo ?? 'personagem',
    (dados.tipo ?? 'personagem') === 'personagem' ? dados.faixa_etaria ?? null : null,
    computar_seed(projeto_id, dados.nome), Date.now(),
  )
  if (dados.descricao_visual_en) gravar_sinc_personagem(banco, id)
}

// Completa uma semente (personagem sem visual): visual, gênero (só se ainda nulo) e voz (só se nula).
// Nome, seed e origem não mudam.
export function completar_semente(
  banco: DatabaseSync,
  id: string,
  dados: { descricao_visual: string; descricao_visual_en?: string | null; genero: 'feminino' | 'masculino' | null; voz: string | null },
): void {
  banco
    .prepare('UPDATE personagens SET descricao_visual = ?, descricao_visual_en = ?, genero = COALESCE(genero, ?), voz = COALESCE(voz, ?) WHERE id = ?')
    .run(dados.descricao_visual, dados.descricao_visual_en ?? null, dados.genero, dados.voz, id)
  if (dados.descricao_visual_en) gravar_sinc_personagem(banco, id)
}
