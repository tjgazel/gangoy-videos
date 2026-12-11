// episodios-e-documento · 4.6 · Documento nas duas fases (spec documento-historia, "Divisão do
// documento em episódios" e "Prompts fiéis ao documento"). Banco temporário real e Ollama fake.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_episodio, gerar_plano } from '../../../backend/roteiro/enredo'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { dividir_em_blocos, dividir_em_partes, dividir_paginas_em_partes } from '../../../backend/documento/documento'
import {
  banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario,
} from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'
import { definir_duracao_formato } from '../../apoio/formato_padrao'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

// Parágrafo k com `tamanho` caracteres e uma marca única no começo.
const paragrafo = (k: number, tamanho: number): string => {
  const marca = `Parágrafo ${k}: Ana fala com Bento. `
  return (marca + 'x'.repeat(tamanho)).slice(0, tamanho)
}
const documento = (n: number, tamanho: number): string =>
  Array.from({ length: n }, (_, i) => paragrafo(i + 1, tamanho)).join('\n\n')

function projeto_com_documento(texto: string, max_min = 3, descricao = ''): string {
  const id = projeto_de_teste(tmp.banco)
  tmp.banco
    .prepare('UPDATE projetos SET modo_documento = \'integral\', documento_historia = ?, descricao = ? WHERE id = ?')
    .run(texto, descricao, id)
  definir_duracao_formato(tmp.banco, id, max_min)
  return id
}

const conteudo = (pedido: { messages: Array<{ content: string }> }): string =>
  pedido.messages.map((m) => m.content).join('\n')

// documento-por-paginas · 1.6: com documento, a fase 1 lê em lotes. Este fake responde ao prompt do
// lote (um episódio por "=== EPISÓDIO n ===") e, nos demais pedidos, devolve uma cena da fase 2.
function chat_fake_lotes(): { chat: FuncaoChatOllama; pedidos: PedidoChatOllama[] } {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const numeros = [...conteudo(pedido).matchAll(/=== EPISÓDIO (\d+) ===/g)].map((m) => Number(m[1]))
    const corpo = numeros.length === 0
      ? { ok: true, cenas: [{ ordem: 1, descricao: 'Cena 1', texto_fala: 'Fala 1.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 }] }
      : {
          ok: true,
          resumo: 'Enredo de teste.',
          personagens: [],
          episodios: numeros.map((n) => ({ numero: n, titulo: `Episódio ${n}`, resumo: `Resumo ${n}` })),
        }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

describe('enredo_documento · Prompt fiel ao documento', () => {
  it('a fase 1 recebe o documento, pede N episódios e grava texto_fonte por episódio', async () => {
    tmp = banco_temporario()
    const texto = documento(3, 1500)
    const partes = dividir_em_partes(texto, 3)
    expect(partes).toHaveLength(3)
    const id = projeto_com_documento(texto, 3, 'Tom de fábula.')
    const fake = chat_fake_lotes()

    await gerar_plano(tmp.banco, id, { chat: fake.chat })

    aprovar_pacotes_de_teste(tmp.banco, id)

    const prompt = conteudo(fake.pedidos[0])
    for (const parte of partes) expect(prompt).toContain(parte)
    expect(prompt).toMatch(/=== EPISÓDIO 3 ===/)
    expect(prompt).not.toMatch(/=== EPISÓDIO 4 ===/)
    expect(prompt).toMatch(/Instrução extra do usuário: Tom de fábula\./)
    expect(prompt).toMatch(/não invente fatos nem personagens/i)
    expect(fake.pedidos[0].options).toBeUndefined()

    const fontes = tmp.banco
      .prepare('SELECT texto_fonte FROM episodios WHERE projeto_id = ? ORDER BY numero')
      .all(id) as Array<{ texto_fonte: string | null }>
    expect(fontes.map((f) => f.texto_fonte)).toEqual(partes)
  })

  // 4.9 · D9 · spec documento-historia, "Blocos do documento": o trecho vira blocos de até 900.
  it('grava em blocos o trecho de cada episódio, cortado entre parágrafos', async () => {
    tmp = banco_temporario()
    const texto = documento(8, 400)
    const partes = dividir_em_partes(texto, 3)
    expect(partes).toHaveLength(2)
    const id = projeto_com_documento(texto, 3)
    const fake = chat_fake_lotes()

    await gerar_plano(tmp.banco, id, { chat: fake.chat })

    aprovar_pacotes_de_teste(tmp.banco, id)

    const linhas = tmp.banco
      .prepare('SELECT blocos FROM episodios WHERE projeto_id = ? ORDER BY numero')
      .all(id) as Array<{ blocos: string }>
    const blocos = linhas.map((l) => JSON.parse(l.blocos) as string[])
    expect(blocos).toEqual(partes.map((p) => dividir_em_blocos(p)))
    expect(blocos.map((b) => b.length)).toEqual([2, 2])
  })

  it('o prompt da fase 2 do episódio 1 contém o trecho dele e a instrução de não inventar', async () => {
    tmp = banco_temporario()
    const texto = documento(3, 1500)
    const partes = dividir_em_partes(texto, 3)
    const id = projeto_com_documento(texto)
    const fake = chat_fake_lotes()
    const deps = { chat: fake.chat }

    await gerar_plano(tmp.banco, id, deps)

    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_episodio(tmp.banco, id, 1, deps)
    const prompt = conteudo(fake.pedidos[1])
    // Com `duracao_min` 3 (mínimo do esquema) a fase 2 recebe o trecho em blocos: confere o começo dele (a 1ª frase).
    expect(prompt).toContain(partes[0].slice(0, 25))
    expect(prompt).not.toContain(partes[1].slice(0, 25))
    expect(prompt).toMatch(/não invente fatos nem personagens/i)
    expect(prompt).toMatch(/segmente/i)
    // elenco-vozes-e-imagens · 5.2: com o elenco no prompt, o modelo deixava a narração vazia.
    expect(prompt).toMatch(/nenhuma frase do trecho fica de fora/i)
    expect(fake.pedidos[1].options).toBeUndefined()
  })

  it('documento longo (prompt > 12.000 caracteres) leva options.num_ctx na fase 1', async () => {
    tmp = banco_temporario()
    const texto = documento(16, 2400)
    const id = projeto_com_documento(texto)
    const fake = chat_fake_lotes()

    await gerar_plano(tmp.banco, id, { chat: fake.chat })

    aprovar_pacotes_de_teste(tmp.banco, id)

    const tamanho = conteudo(fake.pedidos[0]).length
    expect(tamanho).toBeGreaterThan(12_000)
    expect(fake.pedidos[0].options?.num_ctx).toBeGreaterThanOrEqual(8192)
  })

  it('lote com números diferentes dos pedidos é recusado e nada é gravado', async () => {
    tmp = banco_temporario()
    const id = projeto_com_documento(documento(3, 1500))
    const pedidos: PedidoChatOllama[] = []
    const chat: FuncaoChatOllama = async (pedido) => {
      pedidos.push(pedido)
      const corpo = { ok: true, resumo: 'r', personagens: [], episodios: [{ numero: 1, titulo: 'A', resumo: 'B' }] }
      return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
    }

    await expect(gerar_plano(tmp.banco, id, { chat })).rejects.toThrow(/validação/)
    expect(pedidos).toHaveLength(2)
    const { total } = tmp.banco
      .prepare('SELECT COUNT(*) AS total FROM episodios WHERE projeto_id = ?')
      .get(id) as { total: number }
    expect(total).toBe(0)
  })

  it('sem documento a fase 1 não leva texto_fonte nem options', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_fake_fases({ episodios: episodios_fake(2) })

    await gerar_plano(tmp.banco, id, { chat: fake.chat })

    aprovar_pacotes_de_teste(tmp.banco, id)

    expect(fake.pedidos[0].options).toBeUndefined()
    expect(conteudo(fake.pedidos[0])).not.toMatch(/EXATAMENTE \d+ episódios/)
    const fontes = tmp.banco
      .prepare('SELECT texto_fonte FROM episodios WHERE projeto_id = ?')
      .all(id) as Array<{ texto_fonte: string | null }>
    expect(fontes.every((f) => f.texto_fonte === null)).toBe(true)
  })
})

// documento-por-paginas · 1.3: o intervalo do projeto vem de documento_paginas e cada episódio
// grava as páginas da sua parte.
describe('enredo_documento · modo_documento nos prompts', () => {
  it('Prompt fiel ao documento: ligado, lote e fase 2 mandam não inventar e levam o trecho', async () => {
    tmp = banco_temporario()
    const texto = documento(3, 1500)
    const partes = dividir_em_partes(texto, 3)
    const id = projeto_com_documento(texto)
    tmp.banco.prepare('UPDATE projetos SET modo_documento = ? WHERE id = ?').run('integral', id)
    const fake = chat_fake_lotes()
    const deps = { chat: fake.chat }

    await gerar_plano(tmp.banco, id, deps)

    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_episodio(tmp.banco, id, 1, deps)

    const lote = conteudo(fake.pedidos[0])
    for (const parte of partes) expect(lote).toContain(parte)
    expect(lote).toMatch(/não invente fatos nem personagens/i)
    expect(lote).not.toMatch(/pode adaptar/)

    const fase2 = conteudo(fake.pedidos[1])
    expect(fase2).toContain(partes[0].slice(0, 25))
    expect(fase2).toMatch(/não invente/i)
    expect(fase2).toMatch(/nenhuma frase do trecho fica de fora/i)
    expect(fase2).not.toMatch(/pode adaptar/)
  })

  it('Documento como inspiração: desligado, lote e fase 2 trazem o trecho e permitem adaptar, sem "invente"', async () => {
    tmp = banco_temporario()
    const texto = documento(3, 1500)
    const partes = dividir_em_partes(texto, 3)
    const id = projeto_com_documento(texto)
    tmp.banco.prepare('UPDATE projetos SET modo_documento = ? WHERE id = ?').run('inspiracao', id)
    const fake = chat_fake_lotes()
    const deps = { chat: fake.chat }

    await gerar_plano(tmp.banco, id, deps)

    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_episodio(tmp.banco, id, 1, deps)

    const lote = conteudo(fake.pedidos[0])
    for (const parte of partes) expect(lote).toContain(parte)
    expect(lote).toMatch(/pode adaptar/)
    expect(lote).not.toMatch(/invente/i)

    const fase2 = conteudo(fake.pedidos[1])
    expect(fase2).toContain(partes[0].slice(0, 25))
    expect(fase2).not.toContain(partes[1].slice(0, 25))
    expect(fase2).toMatch(/pode adaptar, resumir e criar cenas e falas/)
    expect(fase2).not.toMatch(/invente/i)
    expect(fase2).not.toMatch(/nenhuma frase do trecho fica de fora/i)
  })
})

describe('enredo_documento · Páginas de cada episódio', () => {
  it('grava pagina_inicio e pagina_fim a partir das páginas do intervalo', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const ins = tmp.banco.prepare('INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, ?, ?, ?)')
    for (let n = 1; n <= 6; n++) ins.run(id, n, null, `${paragrafo(n, 1500)}

${paragrafo(n + 100, 1500)}`)
    tmp.banco
      .prepare('UPDATE projetos SET modo_documento = \'integral\', documento_historia = ?, documento_pagina_inicio = 2, documento_pagina_fim = 5 WHERE id = ?')
      .run('recorte', id)
    definir_duracao_formato(tmp.banco, id, 3)
    // limite 1800 por parte: cada parágrafo de 1500 fica sozinho; 2 por página × 4 páginas = 8 partes
    const esperado = dividir_paginas_em_partes(
      [2, 3, 4, 5].map((n) => ({ numero: n, rotulo: null, texto: `${paragrafo(n, 1500)}

${paragrafo(n + 100, 1500)}` })), 3)
    const fake = chat_fake_lotes()
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)

    const linhas = tmp.banco
      .prepare('SELECT pagina_inicio, pagina_fim FROM episodios WHERE projeto_id = ? ORDER BY numero')
      .all(id) as Array<{ pagina_inicio: number; pagina_fim: number }>
    expect(linhas).toEqual(esperado.map((p) => ({ pagina_inicio: p.pagina_inicio, pagina_fim: p.pagina_fim })))
    expect(linhas[0].pagina_inicio).toBe(2)
    expect(linhas[linhas.length - 1].pagina_fim).toBe(5)
  })
})
