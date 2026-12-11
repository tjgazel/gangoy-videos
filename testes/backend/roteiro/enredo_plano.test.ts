// episodios-e-documento · 4.2 · Fase 1: plano de episódios (spec episodios, "Plano de episódios";
// spec enredo-cenas, fase 1 e Regeneração). Banco temporário real e Ollama fake de duas fases.
import { afterEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { gerar_enredo, gerar_plano, listar_cenas } from '../../../backend/roteiro/enredo'
import { criar_personagem, listar_personagens } from '../../../backend/personagens/personagens'
import { obter_projeto } from '../../../backend/projetos/projetos'
import {
  banco_temporario, chat_fake, chat_fake_fases, episodios_fake, momentos_fake, projeto_de_teste, semear_vozes, type BancoTemporario,
} from '../../apoio/auxiliar_enredo'
import { definir_duracao_formato } from '../../apoio/formato_padrao'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

function blocos_do(banco: DatabaseSync, projeto_id: string): Array<string[] | null> {
  const linhas = banco
    .prepare('SELECT blocos FROM episodios WHERE projeto_id = ? ORDER BY numero')
    .all(projeto_id) as Array<{ blocos: string | null }>
  return linhas.map((l) => (l.blocos === null ? null : (JSON.parse(l.blocos) as string[])))
}

function episodios_do(banco: DatabaseSync, projeto_id: string) {
  return banco
    .prepare('SELECT numero, titulo, resumo FROM episodios WHERE projeto_id = ? ORDER BY numero')
    .all(projeto_id) as Array<{ numero: number; titulo: string; resumo: string }>
}

// Projeto com enredo, cenas, um plano anterior e duas vozes no banco (vozes_locais).
async function projeto_com_historia(): Promise<string> {
  const id = projeto_de_teste(tmp.banco)
  semear_vozes(tmp.banco, [{ id: 'pf_dora', genero: 'feminino' }, { id: 'pm_alex', genero: 'masculino' }])
  await gerar_enredo(tmp.banco, id, chat_fake([{}, {}, {}]))
  tmp.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, 1, 'Antigo', 'Resumo antigo')").run(id)
  return id
}

describe('enredo_plano · Plano gravado', () => {
  it('grava 3 episódios, apaga as cenas anteriores, zera num_cenas e sincroniza o cast', async () => {
    tmp = banco_temporario()
    const id = await projeto_com_historia()
    criar_personagem(tmp.banco, id, { nome: 'Ana', descricao_visual: '' })
    expect(listar_cenas(tmp.banco, id)).toHaveLength(3)

    const { chat, pedidos } = chat_fake_fases({
      enredo: 'Novo enredo em episódios.',
      personagens: [
        { nome: 'Ana', descricao_visual: 'mulher ruiva', genero: 'feminino' },
        { nome: 'Rui', descricao_visual: 'homem de barba', genero: 'masculino' },
      ],
      episodios: episodios_fake(3, 4),
    })
    const resultado = await gerar_plano(tmp.banco, id, { chat })

    expect(pedidos).toHaveLength(1)
    expect(resultado.episodios.map((e) => e.numero)).toEqual([1, 2, 3])
    expect(episodios_do(tmp.banco, id)).toEqual([
      { numero: 1, titulo: 'Episódio 1', resumo: 'Resumo 1' },
      { numero: 2, titulo: 'Episódio 2', resumo: 'Resumo 2' },
      { numero: 3, titulo: 'Episódio 3', resumo: 'Resumo 3' },
    ])
    // 4.9 · D9: os 4 momentos de cada episódio viram os blocos.
    expect(blocos_do(tmp.banco, id)).toEqual([momentos_fake(4), momentos_fake(4), momentos_fake(4)])
    expect(listar_cenas(tmp.banco, id)).toHaveLength(0)
    const projeto = obter_projeto(tmp.banco, id)!
    expect(projeto.num_cenas).toBe(0)
    expect(projeto.enredo).toBe('Novo enredo em episódios.')

    const cast = listar_personagens(tmp.banco, id)
    const ana = cast.find((p) => p.nome === 'Ana')!
    const rui = cast.find((p) => p.nome === 'Rui')!
    expect(ana.descricao_visual).toBe('mulher ruiva')
    expect(ana.origem).toBe('usuario')
    expect(ana.voz).toBe('voxcpm/pf_dora')
    expect(rui.origem).toBe('modelo')
    expect(rui.voz).toBe('voxcpm/pm_alex')
  })

})

// 4.9 · D9 · spec episodios, "Prompt do plano".
describe('enredo_plano · Prompt com alvo e momentos', () => {
  it.each([
    [5, 4],
    [3, 2],
    [10, 7],
  ])('alvo de %i min → pede cerca do alvo (±1) e %i momentos', async (alvo, momentos) => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    definir_duracao_formato(tmp.banco, id, alvo)
    const { chat, pedidos } = chat_fake_fases({ episodios: episodios_fake(1, momentos) })
    await gerar_plano(tmp.banco, id, { chat })
    const prompt = pedidos[0].messages[0].content
    expect(prompt).toContain(`cerca de ${alvo} minutos (±1 min)`)
    expect(prompt).toContain(`EXATAMENTE ${momentos} momentos`)
    expect(prompt).toContain('"momentos"')
    expect(prompt).toContain('"episodios"')
  })
})

describe('enredo_plano · Plano sem momentos', () => {
  it.each([
    ['sem momentos', undefined],
    ['com 1 momento', ['Só um.']],
    ['com 9 momentos', momentos_fake(9)],
    ['com momento vazio', ['Início.', ' ']],
  ])('%s → erro em pt-BR e nada alterado', async (_nome, momentos) => {
    tmp = banco_temporario()
    const id = await projeto_com_historia()
    const { chat } = chat_fake_fases({ episodios: [{ titulo: 'T', resumo: 'R', momentos }] })
    await expect(gerar_plano(tmp.banco, id, { chat })).rejects.toMatchObject({
      message: expect.stringContaining('validação'),
      sugestao: expect.stringContaining('momentos'),
    })
    expect(episodios_do(tmp.banco, id)).toEqual([{ numero: 1, titulo: 'Antigo', resumo: 'Resumo antigo' }])
  })
})

describe('enredo_plano · Plano fora do limite', () => {
  it.each([0, 21])('%i episódios → erro em pt-BR e nada alterado', async (n) => {
    tmp = banco_temporario()
    const id = await projeto_com_historia()
    const antes = obter_projeto(tmp.banco, id)!
    const cenas_antes = listar_cenas(tmp.banco, id)

    const { chat } = chat_fake_fases({ enredo: 'Não deve gravar.', episodios: episodios_fake(n) })
    await expect(gerar_plano(tmp.banco, id, { chat })).rejects.toMatchObject({
      message: expect.stringContaining('validação'),
      sugestao: expect.stringContaining('episodios'),
    })

    const depois = obter_projeto(tmp.banco, id)!
    expect(depois.enredo).toBe(antes.enredo)
    expect(depois.num_cenas).toBe(antes.num_cenas)
    expect(listar_cenas(tmp.banco, id)).toEqual(cenas_antes)
    expect(episodios_do(tmp.banco, id)).toEqual([{ numero: 1, titulo: 'Antigo', resumo: 'Resumo antigo' }])
  })
})

// resumo-geral-aprovado · 1.1 · Gerar um novo plano desfaz a aprovação anterior.
describe('enredo_plano · Aprovação do plano', () => {
  it('gerar_plano zera plano_aprovado_em do projeto', async () => {
    tmp = banco_temporario()
    const id = await projeto_com_historia()
    tmp.banco.prepare('UPDATE projetos SET plano_aprovado_em = ? WHERE id = ?').run(123456, id)
    const { chat } = chat_fake_fases({ episodios: episodios_fake(2) })

    await gerar_plano(tmp.banco, id, { chat })

    const linha = tmp.banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get(id)
    expect(linha).toEqual({ plano_aprovado_em: null })
  })
})
