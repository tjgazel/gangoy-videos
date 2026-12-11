// episodios-e-documento · 4.3 · 4.10 · Fase 2 por bloco (spec episodios, "Cenas geradas por bloco em
// cadeia", "Prompt do bloco", "Duração do episódio com tolerância" e "Episódio curto alongado"; spec
// enredo-cenas, "Número de cenas decidido pelo modelo"). Banco temporário real e Ollama fake de duas fases.
import { afterEach, describe, expect, it } from 'vitest'
import { definir_config } from '../../../backend/nucleo/banco'
import {
  alongar_duracoes, gerar_cenas_bloco, gerar_cenas_episodio, gerar_plano, listar_cenas,
} from '../../../backend/roteiro/enredo'
import { listar_personagens } from '../../../backend/personagens/personagens'
import { obter_projeto } from '../../../backend/projetos/projetos'
import {
  banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario, type CenaFake,
} from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'
import { definir_duracao_formato } from '../../apoio/formato_padrao'

let tmp: BancoTemporario
afterEach(() => {
  tmp?.fechar()
  tmp = undefined as unknown as BancoTemporario
})

const cenas = (n: number, extra: CenaFake = {}): CenaFake[] =>
  Array.from({ length: n }, (_, i) => ({ descricao: `C${i + 1}`, ...extra }))

// Projeto com o plano (fase 1) já gravado (`num_momentos` blocos por episódio); `cenas_da_chamada(k)`
// dá as cenas da k-ésima chamada da fase 2.
async function projeto_com_plano(num_episodios: number, cenas_da_chamada: (k: number) => CenaFake[], num_momentos = 2) {
  const id = projeto_de_teste(tmp.banco)
  const fake = chat_fake_fases({
    episodios: episodios_fake(num_episodios, num_momentos),
    cenas_por_episodio: cenas_da_chamada,
  })
  await gerar_plano(tmp.banco, id, { chat: fake.chat })
  aprovar_pacotes_de_teste(tmp.banco, id)
  return { id, deps: { chat: fake.chat }, pedidos: fake.pedidos }
}

const alvo = (id: string, max_min: number) => definir_duracao_formato(tmp.banco, id, max_min)
const conteudo = (p: { messages: Array<{ content: string }> }) => p.messages.map((m) => m.content).join('\n')

describe('enredo_episodio · Duração do episódio com tolerância', () => {
  // Alvo 3 min em 4 blocos: limite de (3 + 1) × 60 / 4 = 60 s por bloco.
  it('Bloco longo demais: 13 cenas faladas de 6 s (78 s), duas vezes, com limite de 60 s é recusado citando o limite e o bloco 1 fica intacto', async () => {
    tmp = banco_temporario()
    const { id, deps, pedidos } = await projeto_com_plano(1, (k) =>
      k === 1 ? cenas(2) : cenas(13, { duracao_s: 5, texto_fala: Array(12).fill('F').join(' ') }), 4)
    alvo(id, 3)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    await expect(gerar_cenas_bloco(tmp.banco, id, 1, 2, deps)).rejects.toThrow(/limite de 60 s/)
    expect(pedidos).toHaveLength(4)
    expect(listar_cenas(tmp.banco, id).map((c) => c.descricao)).toEqual(['C1', 'C2'])
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(2)
  })

  it('Bloco encaixado: cenas que somam 64 s, várias sem fala, são encurtadas até caber em 60 s', async () => {
    tmp = banco_temporario()
    const { id, deps } = await projeto_com_plano(1, () => [
      ...cenas(8, { duracao_s: 6, texto_fala: '' }),
      ...cenas(4, { duracao_s: 4, texto_fala: 'Fala curta.' }),
    ], 4)
    alvo(id, 3)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    const gravadas = listar_cenas(tmp.banco, id)
    expect(gravadas).toHaveLength(12)
    expect(gravadas.reduce((s, c) => s + c.duracao_s, 0)).toBeLessThanOrEqual(60)
    expect(gravadas.filter((c) => c.texto_fala).every((c) => c.duracao_s === 4)).toBe(true)
  })
})

describe('enredo_episodio · Episódio curto alongado', () => {
  it('Episódio curto: alvo 3 min e 30 cenas de 3 a 4 s somando 100 s são alongadas até 120 s, sem erro', async () => {
    tmp = banco_temporario()
    // Cada bloco: 10 cenas de 3 s e 5 de 4 s (50 s); 2 blocos = 30 cenas, 100 s.
    const bloco = () => [...cenas(10, { duracao_s: 3 }), ...cenas(5, { duracao_s: 4 })]
    const { id, deps } = await projeto_com_plano(1, bloco)
    alvo(id, 3)
    expect(await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)).toEqual({ cenas: 15, proximo: { episodio: 1, bloco: 2 } })
    // Antes do último bloco nada é alongado.
    expect(listar_cenas(tmp.banco, id).reduce((s, c) => s + c.duracao_s, 0)).toBe(50)
    expect(await gerar_cenas_bloco(tmp.banco, id, 1, 2, deps)).toEqual({ cenas: 15, proximo: null })
    const gravadas = listar_cenas(tmp.banco, id)
    expect(gravadas).toHaveLength(30)
    expect(gravadas.reduce((s, c) => s + c.duracao_s, 0)).toBe(120)
    expect(gravadas.every((c) => c.duracao_s >= 4 && c.duracao_s <= 6)).toBe(true)
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(30)
  })

  it('alongar_duracoes: +1 s na mais curta, até 6 s cada ou até o mínimo', () => {
    expect(alongar_duracoes([{ duracao_s: 3 }, { duracao_s: 5 }, { duracao_s: 4 }], 15).map((c) => c.duracao_s)).toEqual([5, 5, 5])
    expect(alongar_duracoes([{ duracao_s: 3 }, { duracao_s: 6 }], 20).map((c) => c.duracao_s)).toEqual([6, 6])
    expect(alongar_duracoes([{ duracao_s: 4 }], 3)).toEqual([{ duracao_s: 4 }])
  })
})

describe('enredo_episodio · Prompt do bloco', () => {
  it('Continuidade entre blocos: o prompt do bloco 2 contém o momento 2 e a última fala do bloco 1', async () => {
    tmp = banco_temporario()
    const { id, deps, pedidos } = await projeto_com_plano(2, (k) => [
      { descricao: 'A', texto_fala: `Primeira fala da chamada ${k}.` },
      { descricao: 'B', texto_fala: `Última fala da chamada ${k}.` },
    ])
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    await gerar_cenas_bloco(tmp.banco, id, 1, 2, deps)
    await gerar_cenas_bloco(tmp.banco, id, 2, 1, deps)
    const b1 = conteudo(pedidos[1])
    const b2 = conteudo(pedidos[2])
    expect(b1).toContain('Momento 1.')
    expect(b1).toContain('1. Momento 1. ← esta parte')
    expect(b1).not.toContain('Momento 2. ← esta parte')
    expect(b1).not.toContain('Últimas falas')
    expect(b2).toContain('Momento 2.')
    expect(b2).toContain('Última fala da chamada 1.')
    // No bloco 1 do episódio 2, a continuidade vem do fim do episódio 1.
    expect(conteudo(pedidos[3])).toContain('Última fala da chamada 2.')
    expect(conteudo(pedidos[3])).toContain('Resumo 2')
  })
})

describe('enredo_episodio · Número de cenas decidido pelo modelo', () => {
  // O teto do bloco acompanha a duração: bloco de 180 s (5 min em 2 blocos) → ceil(180 / 3) = 60,
  // mesmo com enredo_max_cenas 4 (que vale como mínimo).
  it('Teto de segurança: acima do teto do bloco (60 para 180 s) é recusado citando 60', async () => {
    tmp = banco_temporario()
    definir_config(tmp.banco, 'enredo_max_cenas', '4')
    const { id, deps } = await projeto_com_plano(1, () => cenas(61))
    await expect(gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)).rejects.toThrow(/teto de 60 cenas/)
    expect(listar_cenas(tmp.banco, id)).toHaveLength(0)
  })

  it('Teto acompanha a duração: 5 cenas passam com enredo_max_cenas 4 num bloco de 180 s', async () => {
    tmp = banco_temporario()
    definir_config(tmp.banco, 'enredo_max_cenas', '4')
    const { id, deps } = await projeto_com_plano(1, () => cenas(5))
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp.banco, id)).toHaveLength(5)
  })

  it('Número de cenas variável: 7 cenas com ordem 1..7, num_cenas 7 e a duração do bloco no prompt', async () => {
    tmp = banco_temporario()
    const { id, deps, pedidos } = await projeto_com_plano(2, () => cenas(7))
    const r = await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(r).toEqual({ cenas: 7, proximo: { episodio: 1, bloco: 2 } })
    const lista = listar_cenas(tmp.banco, id)
    expect(lista.map((c) => c.ordem)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(lista.every((c) => c.episodio === 1)).toBe(true)
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(7)
    const prompt = pedidos[1].messages[0].content
    expect(prompt).toContain('Resumo 1')
    // Alvo padrão de 5 min em 2 blocos: cerca de 150 s, limite (5 + 1) × 60 / 2 = 180 s.
    expect(prompt).toContain('cerca de 150 s')
    expect(prompt).toContain('≤ 180')
  })

  it('Mais de 30 cenas no projeto: 3 episódios × 2 blocos × 10 cenas dão num_cenas 60 e ordens 1..60', async () => {
    tmp = banco_temporario()
    const { id, deps, pedidos } = await projeto_com_plano(3, () => cenas(10, { duracao_s: 3 }))
    expect((await gerar_cenas_episodio(tmp.banco, id, 1, deps)).proximo).toBe(true)
    expect((await gerar_cenas_episodio(tmp.banco, id, 2, deps)).proximo).toBe(true)
    expect(await gerar_cenas_episodio(tmp.banco, id, 3, deps)).toEqual({ cenas: 20, proximo: false })
    const lista = listar_cenas(tmp.banco, id)
    expect(lista.map((c) => c.ordem)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1))
    expect(lista.map((c) => c.episodio)).toEqual(Array.from({ length: 60 }, (_, i) => Math.floor(i / 20) + 1))
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(60)
    // O bloco 1 do episódio 2 (3ª chamada da fase 2) recebe o resumo do 1 como contexto.
    expect(pedidos[3].messages[0].content).toContain('Resumo 1')
    expect(pedidos[3].messages[0].content).toContain('Resumo 2')
  })
})

describe('enredo_episodio · Cenas geradas por bloco em cadeia', () => {
  it('regravar o episódio 2 (o bloco 1 apaga, o 2 acrescenta) mantém o episódio 1 e cria os falantes novos', async () => {
    tmp = banco_temporario()
    const { id, deps } = await projeto_com_plano(2, (k) =>
      k <= 2 ? cenas(2) : k <= 4 ? cenas(1) : cenas(2, { falante: 'Bruno' }))
    await gerar_cenas_episodio(tmp.banco, id, 1, deps)
    await gerar_cenas_episodio(tmp.banco, id, 2, deps)
    const r = await gerar_cenas_episodio(tmp.banco, id, 2, deps)
    expect(r).toEqual({ cenas: 4, proximo: false })
    const lista = listar_cenas(tmp.banco, id)
    expect(lista.filter((c) => c.episodio === 1).map((c) => c.descricao)).toEqual(['C1', 'C2', 'C1', 'C2'])
    const ep2 = lista.filter((c) => c.episodio === 2)
    expect(ep2).toHaveLength(4)
    expect(ep2.every((c) => c.falante === 'Bruno')).toBe(true)
    expect(obter_projeto(tmp.banco, id)!.num_cenas).toBe(8)
    expect(listar_personagens(tmp.banco, id).map((p) => p.nome)).toContain('Bruno')
  })

  it('episódio ou bloco inexistente lança erro 404', async () => {
    tmp = banco_temporario()
    const { id, deps } = await projeto_com_plano(1, () => cenas(1))
    await expect(gerar_cenas_bloco(tmp.banco, id, 5, 1, deps)).rejects.toMatchObject({ status: 404 })
    await expect(gerar_cenas_bloco(tmp.banco, id, 1, 3, deps)).rejects.toMatchObject({ status: 404 })
  })

  it('projeto antigo sem blocos: 1 bloco com o resumo do episódio', async () => {
    tmp = banco_temporario()
    const { id, deps, pedidos } = await projeto_com_plano(1, () => cenas(2))
    tmp.banco.prepare('UPDATE episodios SET blocos = NULL WHERE projeto_id = ?').run(id)
    expect(await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)).toEqual({ cenas: 2, proximo: null })
    expect(conteudo(pedidos[1])).toContain('parte 1 de 1 do episódio 1: Resumo 1')
  })
})
