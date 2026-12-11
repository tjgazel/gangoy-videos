// referencias-visuais · 3.2 · Estado da referência na ficha, aprovar, trocar e remover (spec referencias-visuais
// "Aprovar a referência", "Remover a referência", "Referência desatualizada"; personagens "Referência visual na ficha").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { pasta_ficha } from '../../../backend/nucleo/caminhos'
import { criar_projeto, type Projeto } from '../../../backend/projetos/projetos'
import { criar_personagem, editar_personagem, listar_personagens, obter_personagem } from '../../../backend/personagens/personagens'
import { validar_edicao_personagem } from '../../../backend/personagens/esquema_personagem'
import { aprovar_referencia, remover_referencia } from '../../../backend/personagens/referencia_ficha'
import { assinatura_candidata, prompt_referencia } from '../../../backend/personagens/prompt_referencia'
import { VISUAIS } from '../../../backend/modelos/visuais'
import { esquema_personagem } from '../../../compartilhado/contratos/personagem'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { canal_semente } from '../../apoio/canal_semente'

let dir: string
let workspace: string
let banco: DatabaseSync
let projeto: Projeto

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-refficha-'))
  workspace = path.join(dir, 'ws')
  banco = abrir_banco(path.join(dir, 'teste.sqlite'), { log: () => {} })
  projeto = criar_projeto(banco, {
    titulo: 'Série', descricao: 'd', resolucao: '720p', duracao_cena_s: 5, num_cenas: 1,
    modo_voz: 'narrado', voz_narrador: 'pf_dora', canal_id: canal_semente(banco), visual: 'desenho_2d',
  })
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const estilo = (id: string): string => VISUAIS.find((v) => v.id === id)!.estilo_prompt

function ficha(nome = 'Ana', en: string | null = 'a young woman with a red scarf') {
  const f = criar_personagem(banco, projeto.id, { nome, descricao_visual: `${nome} em português`, genero: 'feminino', voz: null })
  if (en) banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run(en, f.id)
  return obter_personagem(banco, projeto.id, f.id)!
}

// Grava uma candidata como o job grava: arquivo + linha com a assinatura do prompt de hoje.
function candidata(ficha_id: string, indice: number, conteudo = `png-${indice}`, assinatura?: string): void {
  const f = obter_personagem(banco, projeto.id, ficha_id)!
  const pasta = pasta_ficha(workspace, projeto.alias, ficha_id)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, `candidata_${indice}.png`), conteudo)
  const sig = assinatura ?? assinatura_candidata(prompt_referencia(f, estilo('desenho_2d')))
  banco.prepare('INSERT INTO candidatas_referencia (personagem_id, indice, assinatura, seed, criada_em) VALUES (?, ?, ?, ?, ?)')
    .run(ficha_id, indice, sig, '1', 1000 + indice)
}

describe('pasta_ficha', () => {
  it('fica em projetos/<alias>/fichas/<id>', () => {
    expect(pasta_ficha('/ws', 'meu-video', 'f1')).toBe(path.join('/ws', 'projetos', 'meu-video', 'fichas', 'f1'))
  })
})

describe('campo referencia da ficha', () => {
  it('ficha sem nada: não aprovada, sem candidatas, sem geração', () => {
    const f = ficha()
    expect(f.referencia).toEqual({ aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false })
    expect(esquema_personagem.parse(f).referencia).toEqual(f.referencia)
  })

  it('traz as candidatas da rodada, com URL versionada, pela lista da série', () => {
    const f = ficha()
    candidata(f.id, 2)
    candidata(f.id, 1)
    const lida = listar_personagens(banco, projeto.id)[0].referencia
    expect(lida.candidatas).toEqual([
      { indice: 1, url: `/api/midia/${projeto.id}/fichas/${f.id}/candidata_1.png?v=1001` },
      { indice: 2, url: `/api/midia/${projeto.id}/fichas/${f.id}/candidata_2.png?v=1002` },
    ])
    expect(lida.aprovada).toBe(false)
  })

  it('gerando é verdadeiro com job de candidata pendente ou executando, e falso depois', () => {
    const f = ficha()
    const inserir = (status: string, ref: string) => banco.prepare('INSERT INTO jobs (id, nome, referencia, prioridade, status, criado_em) VALUES (?, ?, ?, ?, ?, ?)')
      .run(`j-${status}-${ref}`, 'render_referencia', ref, 'interativo', status, 1)
    inserir('concluido', `ref_visual:${f.id}:1`)
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.gerando).toBe(false)
    inserir('pendente', `ref_visual:${f.id}:2`)
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.gerando).toBe(true)
    inserir('executando', `ref_visual:${ficha('Léo').id}:1`)
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.gerando).toBe(true)
  })
})

describe('aprovar_referencia', () => {
  it('copia a candidata para referencia.png e grava índice, assinatura e data', async () => {
    const f = ficha()
    candidata(f.id, 1)
    candidata(f.id, 2, 'bytes-da-2')
    await aprovar_referencia(banco, workspace, f.id, 2)
    const pasta = pasta_ficha(workspace, projeto.alias, f.id)
    expect(readFileSync(path.join(pasta, 'referencia.png'), 'utf8')).toBe('bytes-da-2')
    const r = obter_personagem(banco, projeto.id, f.id)!.referencia
    expect(r).toMatchObject({ aprovada: true, indice: 2, desatualizada: false, gerando: false })
    expect(r.url).toMatch(new RegExp(`^/api/midia/${projeto.id}/fichas/${f.id}/referencia\\.png\\?v=\\d+$`))
    expect(r.candidatas.map((c) => c.indice)).toEqual([1, 2])
    const linha = banco.prepare('SELECT referencia_assinatura AS a, referencia_aprovada_em AS e FROM personagens WHERE id = ?').get(f.id) as { a: string; e: number }
    expect(linha.a).toMatch(/^[0-9a-f]{64}$/)
    expect(linha.e).toBeGreaterThan(0)
  })

  it('aprovar outra candidata troca a referência', async () => {
    const f = ficha()
    candidata(f.id, 1, 'um')
    candidata(f.id, 3, 'tres')
    await aprovar_referencia(banco, workspace, f.id, 1)
    await aprovar_referencia(banco, workspace, f.id, 3)
    expect(readFileSync(path.join(pasta_ficha(workspace, projeto.alias, f.id), 'referencia.png'), 'utf8')).toBe('tres')
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.indice).toBe(3)
  })

  it('candidata ainda não gerada: 409 e a referência não muda', async () => {
    const f = ficha()
    candidata(f.id, 1)
    await aprovar_referencia(banco, workspace, f.id, 1)
    const erro = await aprovar_referencia(banco, workspace, f.id, 3).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).status).toBe(409)
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.indice).toBe(1)
  })

  it('linha da candidata sem o arquivo no disco: 409', async () => {
    const f = ficha()
    candidata(f.id, 1)
    rmSync(path.join(pasta_ficha(workspace, projeto.alias, f.id), 'candidata_1.png'))
    expect(((await aprovar_referencia(banco, workspace, f.id, 1).catch((e: unknown) => e)) as ErroOperacional).status).toBe(409)
  })

  it('ficha inexistente: 404', async () => {
    const erro = (await aprovar_referencia(banco, workspace, 'nao-existe', 1).catch((e: unknown) => e)) as ErroOperacional
    expect(erro.status).toBe(404)
  })
})

describe('remover_referencia', () => {
  it('apaga referencia.png e a aprovação, mantendo as candidatas', async () => {
    const f = ficha()
    candidata(f.id, 1)
    candidata(f.id, 2)
    await aprovar_referencia(banco, workspace, f.id, 2)
    remover_referencia(banco, workspace, f.id)
    const pasta = pasta_ficha(workspace, projeto.alias, f.id)
    expect(existsSync(path.join(pasta, 'referencia.png'))).toBe(false)
    expect(existsSync(path.join(pasta, 'candidata_1.png'))).toBe(true)
    const r = obter_personagem(banco, projeto.id, f.id)!.referencia
    expect(r).toMatchObject({ aprovada: false, url: null, indice: null, desatualizada: false })
    expect(r.candidatas).toHaveLength(2)
  })

  it('remover uma referência que não existe não muda nada', () => {
    const f = ficha()
    expect(() => remover_referencia(banco, workspace, f.id)).not.toThrow()
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.aprovada).toBe(false)
  })

  it('ficha inexistente: 404', () => {
    expect(() => remover_referencia(banco, workspace, 'nao-existe')).toThrow(ErroOperacional)
  })
})

describe('referência desatualizada', () => {
  it('ficha editada depois da aprovação: continua aprovada e vem desatualizada', async () => {
    const f = ficha()
    candidata(f.id, 1)
    await aprovar_referencia(banco, workspace, f.id, 1)
    editar_personagem(banco, f.id, { descricao_visual_en: 'a young woman with a blue scarf' })
    const r = obter_personagem(banco, projeto.id, f.id)!.referencia
    expect(r).toMatchObject({ aprovada: true, desatualizada: true })
  })

  it('editar só o texto em português não desatualiza', async () => {
    const f = ficha()
    candidata(f.id, 1)
    await aprovar_referencia(banco, workspace, f.id, 1)
    editar_personagem(banco, f.id, { descricao_visual: 'outro texto' })
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.desatualizada).toBe(false)
  })

  it('troca de visual desatualiza todas as referências aprovadas da série', async () => {
    const a = ficha('Ana')
    const b = ficha('Léo', 'a boy with a hat')
    candidata(a.id, 1)
    candidata(b.id, 1)
    await aprovar_referencia(banco, workspace, a.id, 1)
    await aprovar_referencia(banco, workspace, b.id, 1)
    banco.prepare('UPDATE projetos SET visual = ? WHERE id = ?').run('realista', projeto.id)
    expect(listar_personagens(banco, projeto.id).map((p) => p.referencia.desatualizada)).toEqual([true, true])
  })

  it('apagar o inglês depois de aprovar também a desatualiza', async () => {
    const f = ficha()
    candidata(f.id, 1)
    await aprovar_referencia(banco, workspace, f.id, 1)
    banco.prepare('UPDATE personagens SET descricao_visual_en = NULL WHERE id = ?').run(f.id)
    expect(obter_personagem(banco, projeto.id, f.id)!.referencia.desatualizada).toBe(true)
  })
})

describe('referência acompanha a ficha', () => {
  it('renomear mantém a aprovada e as candidatas', async () => {
    const f = ficha()
    candidata(f.id, 1)
    candidata(f.id, 4)
    await aprovar_referencia(banco, workspace, f.id, 4)
    const antes = obter_personagem(banco, projeto.id, f.id)!.referencia
    const depois = editar_personagem(banco, f.id, { nome: 'Ana Maria' })!.referencia
    expect(depois).toEqual(antes)
    expect(depois.candidatas).toHaveLength(2)
  })

  it('PATCH com referencia é recusado pelo contrato de edição (400)', () => {
    const r = validar_edicao_personagem({ referencia: { aprovada: true } })
    expect(r.valido).toBe(false)
    expect(validar_edicao_personagem({ nome: 'X', referencia: null }).valido).toBe(false)
  })

  it('apagar a ficha leva as candidatas (cascata)', () => {
    const f = ficha()
    candidata(f.id, 1)
    banco.prepare('DELETE FROM personagens WHERE id = ?').run(f.id)
    expect(banco.prepare('SELECT count(*) AS n FROM candidatas_referencia').get()).toEqual({ n: 0 })
  })
})
