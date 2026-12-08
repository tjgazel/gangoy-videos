// documento-por-paginas · 1.6 · Leitura do documento aos poucos na fase 1 (D7 e D8): lotes de
// episódios, resumo acumulado, etapas do job, falha num lote e teto de 300 episódios.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_plano, CARACTERES_POR_LOTE, EPISODIOS_MAXIMO_DOCUMENTO } from '../backend/modulos/enredo'
import type { FuncaoChatOllama } from '../backend/modulos/enredo'
import type { PedidoChatOllama } from '../backend/modulos/servico_ollama'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from './auxiliar_enredo'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

const vozes_fake = async () => [{ id: 'pf_dora', nome: 'Dora' }]

const conteudo = (pedido: PedidoChatOllama): string => pedido.messages.map((m) => m.content).join('\n')

const numeros_do_pedido = (pedido: PedidoChatOllama): number[] =>
  [...conteudo(pedido).matchAll(/=== EPISÓDIO (\d+) ===/g)].map((m) => Number(m[1]))

const paragrafo = (k: number, tamanho: number): string =>
  (`Parágrafo ${k}: Ana fala com Bento. ` + 'x'.repeat(tamanho)).slice(0, tamanho)

// Projeto com `n` páginas de um parágrafo cada (uma parte por página, com max_min suficiente).
function projeto_com_paginas(n: number, tamanho: number, max_min: number): string {
  const id = projeto_de_teste(tmp.banco)
  const ins = tmp.banco.prepare('INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, ?, ?, ?)')
  for (let k = 1; k <= n; k++) ins.run(id, k, null, paragrafo(k, tamanho))
  tmp.banco
    .prepare('UPDATE projetos SET documento_historia = ?, documento_pagina_inicio = 1, documento_pagina_fim = ?, max_min_episodio = ? WHERE id = ?')
    .run('documento', n, max_min, id)
  return id
}

interface OpcoesFake {
  resumo?: (lote: number) => string
  // Devolve true para o pedido (1-based) responder com JSON fora do esquema.
  invalido?: (pedido: number) => boolean
}

// Ollama fake do lote: devolve um episódio para cada "=== EPISÓDIO n ===" do prompt.
function chat_lotes(opcoes: OpcoesFake = {}): { chat: FuncaoChatOllama; pedidos: PedidoChatOllama[] } {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    if (opcoes.invalido?.(pedidos.length)) return { message: { role: 'assistant', content: '{"ok": false}' } }
    const corpo = {
      ok: true,
      resumo: opcoes.resumo?.(pedidos.length) ?? `Resumo do lote ${pedidos.length}.`,
      personagens: [{ nome: `Pessoa ${pedidos.length}`, descricao_visual: 'cabelo curto', genero: null }],
      episodios: numeros_do_pedido(pedido).map((n) => ({ numero: n, titulo: `Título ${n}`, resumo: `Resumo ${n}` })),
    }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

const enredo_de = (id: string): string =>
  (tmp.banco.prepare('SELECT enredo FROM projetos WHERE id = ?').get(id) as { enredo: string }).enredo

describe('Leitura em lotes', () => {
  it('5 episódios de ~5.000 caracteres viram 3 pedidos (1–2, 3–4, 5) com o resumo levado adiante', async () => {
    tmp = banco_temporario()
    expect(CARACTERES_POR_LOTE).toBe(12_000)
    const id = projeto_com_paginas(5, 5000, 9)
    const fake = chat_lotes()

    const r = await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })

    expect(fake.pedidos).toHaveLength(3)
    expect(fake.pedidos.map(numeros_do_pedido)).toEqual([[1, 2], [3, 4], [5]])
    expect(conteudo(fake.pedidos[1])).toContain('Resumo do lote 1.')
    expect(conteudo(fake.pedidos[2])).toContain('Resumo do lote 2.')
    expect(conteudo(fake.pedidos[1])).toContain('Pessoa 1')
    expect(conteudo(fake.pedidos[0])).toContain(paragrafo(1, 5000))
    expect(conteudo(fake.pedidos[0])).not.toContain(paragrafo(3, 5000))
    expect(enredo_de(id)).toBe('Resumo do lote 3.')
    expect(r.enredo).toBe('Resumo do lote 3.')
    expect(r.episodios.map((e) => e.titulo)).toEqual(['Título 1', 'Título 2', 'Título 3', 'Título 4', 'Título 5'])
    const nomes = tmp.banco.prepare('SELECT nome FROM personagens WHERE projeto_id = ?').all(id) as Array<{ nome: string }>
    expect(nomes.map((n) => n.nome)).toEqual(expect.arrayContaining(['Pessoa 1', 'Pessoa 2', 'Pessoa 3']))
    const eps = tmp.banco
      .prepare('SELECT texto_fonte, pagina_inicio FROM episodios WHERE projeto_id = ? ORDER BY numero')
      .all(id) as Array<{ texto_fonte: string; pagina_inicio: number }>
    expect(eps[4]).toEqual({ texto_fonte: paragrafo(5, 5000), pagina_inicio: 5 })
  })

  it('um episódio maior que 12.000 caracteres vai sozinho no lote', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(2, 13_000, 30)
    const fake = chat_lotes()
    await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    expect(fake.pedidos).toHaveLength(2)
    expect(fake.pedidos[0].options?.num_ctx).toBeGreaterThanOrEqual(8192)
  })

  it('o resumo acima de 3.000 caracteres é cortado pelo servidor', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(2, 5000, 9)
    const fake = chat_lotes({ resumo: () => 'a'.repeat(3000) + 'b'.repeat(1000) })
    await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    expect(fake.pedidos).toHaveLength(1)
    expect(enredo_de(id)).toBe('a'.repeat(3000))
  })
})

describe('Progresso da leitura', () => {
  it('reportar recebe "Lendo o documento: parte k de 3"', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(5, 5000, 9)
    const fake = chat_lotes()
    const etapas: Array<[number, string]> = []
    await gerar_plano(tmp.banco, id, {
      chat: fake.chat, listar_vozes: vozes_fake, reportar: (p, e) => etapas.push([p, e]),
    })
    expect(etapas.map((e) => e[1])).toEqual([
      'Lendo o documento: parte 1 de 3', 'Lendo o documento: parte 2 de 3', 'Lendo o documento: parte 3 de 3',
    ])
    const progressos = etapas.map((e) => e[0])
    expect([...progressos].sort((a, b) => a - b)).toEqual(progressos)
    expect(progressos[0]).toBeGreaterThanOrEqual(10)
    expect(progressos[2]).toBeLessThanOrEqual(90)
  })
})

describe('Falha num lote', () => {
  it('2º lote inválido duas vezes: erro e o projeto mantém enredo, episódios e cenas', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(5, 5000, 9)
    tmp.banco.prepare('UPDATE projetos SET enredo = ? WHERE id = ?').run('Enredo antigo', id)
    tmp.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, 1, 'Antigo', 'r')").run(id)
    tmp.banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', ?, 1, 'd', 's', 1)")
      .run(id)
    // pedidos: 1 (lote 1 ok), 2 e 3 (lote 2 inválido na tentativa e na nova tentativa)
    const fake = chat_lotes({ invalido: (n) => n === 2 || n === 3 })

    await expect(gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake }))
      .rejects.toThrow(/validação/)
    expect(fake.pedidos).toHaveLength(3)
    expect(conteudo(fake.pedidos[2])).toMatch(/recusada/)
    expect(enredo_de(id)).toBe('Enredo antigo')
    const eps = tmp.banco.prepare('SELECT titulo FROM episodios WHERE projeto_id = ?').all(id) as Array<{ titulo: string }>
    expect(eps).toEqual([{ titulo: 'Antigo' }])
    const { total } = tmp.banco
      .prepare('SELECT COUNT(*) AS total FROM cenas WHERE projeto_id = ?')
      .get(id) as { total: number }
    expect(total).toBe(1)
  })

  it('uma recusa seguida de resposta válida segue sem erro', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(2, 5000, 9)
    const fake = chat_lotes({ invalido: (n) => n === 1 })
    await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    expect(fake.pedidos).toHaveLength(2)
  })
})

describe('Teto de episódios com documento', () => {
  it('mais de 300 partes: erro 422 antes de qualquer pedido', async () => {
    tmp = banco_temporario()
    expect(EPISODIOS_MAXIMO_DOCUMENTO).toBe(300)
    const id = projeto_com_paginas(301, 1300, 3)
    const fake = chat_lotes()
    await expect(gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake }))
      .rejects.toThrow(/301.*300|300.*301/)
    expect(fake.pedidos).toHaveLength(0)
  })

  it('Documento com mais de 20 episódios: 25 partes viram 25 episódios', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(25, 600, 1)
    const fake = chat_lotes()
    const r = await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    expect(r.episodios).toHaveLength(25)
    const { total } = tmp.banco
      .prepare('SELECT COUNT(*) AS total FROM episodios WHERE projeto_id = ?')
      .get(id) as { total: number }
    expect(total).toBe(25)
  })
})
