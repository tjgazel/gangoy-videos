// resumo-fiel-documento · 3.2 · D5/D6/D7/D9 · Fase 1 no modo resumo: episódios a partir dos fatos
// marcados, uma chamada de título e resumo, blocos de fatos `[p. N]` e redistribuição com travados.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_plano, type FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import { gravar_fatos, listar_fatos } from '../../../backend/documento/fatos_documento'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { definir_duracao_formato } from '../../apoio/formato_padrao'

let tmp: BancoTemporario | null = null
afterEach(() => { tmp?.fechar(); tmp = null })

const conteudo = (pedido: PedidoChatOllama): string => pedido.messages.map((m) => m.content).join('\n')
const numeros_do_pedido = (pedido: PedidoChatOllama): number[] =>
  [...conteudo(pedido).matchAll(/=== EPISÓDIO (\d+) ===/g)].map((m) => Number(m[1]))

const texto_pagina = (n: number, tamanho = 200): string => (`Página ${n}: Ana conversa com Bento. ` + 'y'.repeat(tamanho)).slice(0, tamanho)

// Projeto com documento em `paginas` páginas, modo resumo e `n` fatos essenciais (marcados).
function projeto_resumo(n: number, opcoes: { paginas?: number; tamanho?: number; max_min?: number; pagina_do?: (i: number) => number } = {}) {
  tmp = banco_temporario()
  const banco = tmp.banco
  const id = projeto_de_teste(banco)
  const paginas = opcoes.paginas ?? 4
  const ins = banco.prepare('INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, ?, ?, ?)')
  for (let k = 1; k <= paginas; k++) ins.run(id, k, null, texto_pagina(k, opcoes.tamanho))
  banco
    .prepare(
      "UPDATE projetos SET documento_historia = 'documento', documento_pagina_inicio = 1, documento_pagina_fim = ?, modo_documento = 'resumo' WHERE id = ?",
    )
    .run(paginas, id)
  definir_duracao_formato(banco, id, opcoes.max_min ?? 5)
  const pagina_do = opcoes.pagina_do ?? ((i: number) => (i <= 6 ? 1 : i <= 12 ? 2 : 3))
  gravar_fatos(
    banco,
    id,
    Array.from({ length: n }, (_, j) => ({ texto: `Fato ${j + 1}.`, pagina: pagina_do(j + 1), importancia: 'essencial' as const, personagens: [] })),
  )
  return { banco, id }
}

// Ollama fake: um título e um resumo para cada "=== EPISÓDIO n ===" do prompt.
function chat_plano(invalido?: (pedido: number) => boolean): { chat: FuncaoChatOllama; pedidos: PedidoChatOllama[] } {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    if (invalido?.(pedidos.length)) return { message: { role: 'assistant', content: '{"ok": false}' } }
    const corpo = {
      ok: true,
      enredo: `Enredo ${pedidos.length}.`,
      personagens: [{ nome: 'Ana', descricao_visual: 'cabelo curto', genero: 'feminino' }],
      episodios: numeros_do_pedido(pedido).map((n) => ({ numero: n, titulo: `Título ${n} v${pedidos.length}`, resumo: `Resumo ${n}` })),
    }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

interface LinhaEpisodio {
  numero: number
  titulo: string
  blocos: string
  texto_fonte: string
  pagina_inicio: number
  pagina_fim: number
}
const episodios_de = (banco: BancoTemporario['banco'], id: string): LinhaEpisodio[] =>
  banco
    .prepare('SELECT numero, titulo, blocos, texto_fonte, pagina_inicio, pagina_fim FROM episodios WHERE projeto_id = ? ORDER BY numero')
    .all(id) as unknown as LinhaEpisodio[]

describe('gerar_plano · modo resumo', () => {
  it('14 fatos marcados com 5 min por episódio viram 2 episódios com blocos de fatos', async () => {
    const { banco, id } = projeto_resumo(14)
    const fake = chat_plano()

    const r = await gerar_plano(banco, id, { chat: fake.chat })

    expect(fake.pedidos).toHaveLength(1)
    expect(numeros_do_pedido(fake.pedidos[0])).toEqual([1, 2])
    expect(conteudo(fake.pedidos[0])).toContain('[p. 1] Fato 1.')
    expect(r.episodios.map((e) => e.numero)).toEqual([1, 2])
    expect(r.enredo).toBe('Enredo 1.')
    const eps = episodios_de(banco, id)
    expect(eps).toHaveLength(2)
    const blocos1 = JSON.parse(eps[0].blocos) as string[]
    expect(blocos1).toHaveLength(3)
    expect(blocos1[0]).toBe('[p. 1] Fato 1.\n[p. 1] Fato 2.\n[p. 1] Fato 3.\n[p. 1] Fato 4.')
    expect(blocos1[2]).toBe('[p. 2] Fato 9.\n[p. 2] Fato 10.\n[p. 2] Fato 11.\n[p. 2] Fato 12.')
    expect(JSON.parse(eps[1].blocos)).toEqual(['[p. 3] Fato 13.\n[p. 3] Fato 14.'])
    expect(eps[0]).toMatchObject({ pagina_inicio: 1, pagina_fim: 2, texto_fonte: `${texto_pagina(1)}\n\n${texto_pagina(2)}`, titulo: 'Título 1 v1' })
    expect(eps[1]).toMatchObject({ pagina_inicio: 3, pagina_fim: 3, texto_fonte: texto_pagina(3) })
    const fatos = listar_fatos(banco, id)
    expect(fatos.filter((f) => f.episodio === 1)).toHaveLength(12)
    expect(fatos.filter((f) => f.episodio === 2).map((f) => f.texto)).toEqual(['Fato 13.', 'Fato 14.'])
    const proj = banco.prepare('SELECT enredo, plano_aprovado_em FROM projetos WHERE id = ?').get(id) as { enredo: string; plano_aprovado_em: number | null }
    expect(proj).toEqual({ enredo: 'Enredo 1.', plano_aprovado_em: null })
  })

  it('sem fatos marcados lança 409 e não chama o Ollama', async () => {
    const { banco, id } = projeto_resumo(3)
    banco.prepare('UPDATE fatos_documento SET selecionado = 0 WHERE projeto_id = ?').run(id)
    const fake = chat_plano()
    const erro = await gerar_plano(banco, id, { chat: fake.chat }).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).status).toBe(409)
    expect((erro as ErroOperacional).mensagem).toContain('fatos marcados')
    expect(fake.pedidos).toHaveLength(0)
  })

  it('episódio com cenas fica intacto e o seguinte é refeito sem os fatos desmarcados', async () => {
    const { banco, id } = projeto_resumo(20)
    await gerar_plano(banco, id, { chat: chat_plano().chat })
    const antes = episodios_de(banco, id)
    expect(antes).toHaveLength(2)
    const cena_id = crypto.randomUUID()
    banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, episodio) VALUES (?, ?, 1, 'cena 1', 's', 1, 1)")
      .run(cena_id, id)
    banco.prepare('UPDATE projetos SET plano_aprovado_em = 123 WHERE id = ?').run(id)
    const do_ep2 = listar_fatos(banco, id).filter((f) => f.episodio === 2)
    expect(do_ep2).toHaveLength(8)
    const desmarcados = do_ep2.slice(0, 3).map((f) => f.id)
    for (const f of desmarcados) banco.prepare('UPDATE fatos_documento SET selecionado = 0 WHERE id = ?').run(f)

    const fake = chat_plano()
    const r = await gerar_plano(banco, id, { chat: fake.chat })

    expect(numeros_do_pedido(fake.pedidos[0])).toEqual([2])
    expect(conteudo(fake.pedidos[0])).not.toContain('Fato 1.\n')
    expect(r.episodios.map((e) => e.numero)).toEqual([2])
    const depois = episodios_de(banco, id)
    expect(depois[0]).toEqual(antes[0])
    expect(depois[1].titulo).toBe('Título 2 v1')
    const blocos2 = (JSON.parse(depois[1].blocos) as string[]).join('\n')
    expect(blocos2).not.toContain('Fato 13.')
    expect(blocos2).toContain('Fato 16.')
    expect(blocos2.split('\n')).toHaveLength(5)
    const cenas = banco.prepare('SELECT id, episodio FROM cenas WHERE projeto_id = ?').all(id) as Array<{ id: string; episodio: number }>
    expect(cenas).toEqual([{ id: cena_id, episodio: 1 }])
    const fatos = listar_fatos(banco, id)
    expect(fatos.filter((f) => f.episodio === 1)).toHaveLength(12)
    expect(fatos.filter((f) => desmarcados.includes(f.id)).every((f) => f.episodio === null)).toBe(true)
    expect(fatos.filter((f) => f.episodio === 2)).toHaveLength(5)
    const proj = banco.prepare('SELECT enredo, plano_aprovado_em FROM projetos WHERE id = ?').get(id) as { enredo: string; plano_aprovado_em: number | null }
    expect(proj).toEqual({ enredo: 'Enredo 1.', plano_aprovado_em: 123 })
  })

  it('não divide por tamanho: o número de episódios vem dos fatos, não do recorte', async () => {
    // 3 páginas de 13.000 caracteres e 1 min por episódio: no modo integral seriam vários episódios.
    const { banco, id } = projeto_resumo(2, { paginas: 3, tamanho: 13_000, max_min: 3, pagina_do: (i) => i })
    const fake = chat_plano()
    const r = await gerar_plano(banco, id, { chat: fake.chat })
    expect(r.episodios).toHaveLength(1)
    expect(episodios_de(banco, id)).toHaveLength(1)
    expect(fake.pedidos).toHaveLength(1)
    expect(conteudo(fake.pedidos[0])).not.toContain('y'.repeat(100))
  })

  it('resposta inválida leva a uma nova tentativa com os erros no prompt', async () => {
    const { banco, id } = projeto_resumo(4)
    const fake = chat_plano((n) => n === 1)
    const r = await gerar_plano(banco, id, { chat: fake.chat })
    expect(fake.pedidos).toHaveLength(2)
    expect(conteudo(fake.pedidos[1])).toContain('A resposta anterior foi recusada por:')
    expect(conteudo(fake.pedidos[1])).toContain('Corrija e devolva o JSON completo.')
    expect(r.episodios).toHaveLength(1)
  })

  it('duas respostas inválidas lançam erro sem gravar episódios', async () => {
    const { banco, id } = projeto_resumo(4)
    const fake = chat_plano(() => true)
    await expect(gerar_plano(banco, id, { chat: fake.chat })).rejects.toBeInstanceOf(ErroOperacional)
    expect(episodios_de(banco, id)).toHaveLength(0)
  })
})
