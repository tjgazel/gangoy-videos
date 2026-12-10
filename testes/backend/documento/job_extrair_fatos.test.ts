// resumo-fiel-documento · 2.3 · Job `extrair_fatos`: lê o recorte em lotes de páginas, pede os fatos
// ao Ollama (com uma nova tentativa) e só no fim grava a lista com `gravar_fatos`.
import { afterEach, describe, expect, it } from 'vitest'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import { criar_manipulador_extrair_fatos } from '../../../backend/documento/job_extrair_fatos'
import { gravar_fatos, listar_fatos } from '../../../backend/documento/fatos_documento'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { definir_config } from '../../../backend/nucleo/banco'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

const conteudo = (pedido: PedidoChatOllama): string => pedido.messages.map((m) => m.content).join('\n')

const paginas_do_pedido = (pedido: PedidoChatOllama): number[] =>
  [...new Set([...conteudo(pedido).matchAll(/^\[p\. (\d+)\]/gm)].map((m) => Number(m[1])))]

// Projeto com `n` páginas (dois parágrafos cada) e recorte [inicio, fim].
function projeto_com_paginas(n: number, inicio: number, fim: number, tamanho = 40): string {
  const id = projeto_de_teste(tmp.banco)
  const ins = tmp.banco.prepare('INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, ?, ?, ?)')
  for (let k = 1; k <= n; k++) {
    const par = (j: number): string => (`Página ${k} parágrafo ${j}. ` + 'x'.repeat(tamanho)).slice(0, tamanho)
    ins.run(id, k, null, `${par(1)}\n\n${par(2)}`)
  }
  tmp.banco
    .prepare('UPDATE projetos SET documento_historia = ?, documento_pagina_inicio = ?, documento_pagina_fim = ? WHERE id = ?')
    .run('documento', inicio, fim, id)
  return id
}

const resposta = (corpo: unknown): unknown => ({ message: { role: 'assistant', content: JSON.stringify(corpo) } })

function lote(fatos: Array<{ texto: string; pagina: number; importancia: string }>, n = 1): unknown {
  return resposta({
    ok: true,
    resumo: `Resumo do lote ${n}.`,
    personagens: [{ nome: `Pessoa ${n}`, descricao_visual: 'cabelo curto', genero: null }],
    fatos: fatos.map((f) => ({ ...f, personagens: [] })),
  })
}

function apoio(projeto_id: string, signal = new AbortController().signal, etapas: string[] = []): ApoioJob {
  return {
    job: { id: 'j1', projeto_id } as unknown as Job,
    parametros: { projeto_id },
    signal,
    url_comfyui: null,
    reportar: (_p, etapa) => { if (etapa) etapas.push(etapa) },
  }
}

describe('job extrair_fatos', () => {
  it('recorte 3–5: grava os 4 fatos em ordem, nas páginas do recorte, marcados pelo nível', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(6, 3, 5)
    const pedidos: PedidoChatOllama[] = []
    const chat: FuncaoChatOllama = async (pedido) => {
      pedidos.push(pedido)
      return lote([
        { texto: 'Fato A', pagina: 3, importancia: 'essencial' },
        { texto: 'Fato B', pagina: 4, importancia: 'detalhe' },
        { texto: 'Fato C', pagina: 4, importancia: 'relevante' },
        { texto: 'Fato D', pagina: 5, importancia: 'essencial' },
      ])
    }
    const etapas: string[] = []
    await criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id, undefined, etapas))

    expect(pedidos).toHaveLength(1)
    expect(paginas_do_pedido(pedidos[0])).toEqual([3, 4, 5])
    expect(conteudo(pedidos[0])).toContain('[p. 3] Página 3 parágrafo 1.')
    expect(conteudo(pedidos[0])).toContain('[p. 3] Página 3 parágrafo 2.')
    expect(conteudo(pedidos[0])).not.toContain('Página 2 parágrafo')
    const fatos = listar_fatos(tmp.banco, id)
    expect(fatos.map((f) => f.texto)).toEqual(['Fato A', 'Fato B', 'Fato C', 'Fato D'])
    expect(fatos.every((f) => f.pagina >= 3 && f.pagina <= 5)).toBe(true)
    // nível padrão "equilibrado": essencial e relevante marcados.
    expect(fatos.map((f) => f.selecionado)).toEqual([true, false, true, true])
    expect(etapas.length).toBeGreaterThan(0)
    // Personagens novos não vão para o banco.
    const nomes = tmp.banco.prepare('SELECT nome FROM personagens WHERE projeto_id = ?').all(id) as Array<{ nome: string }>
    expect(nomes.map((n) => n.nome)).not.toContain('Pessoa 1')
  })

  it('página fora do lote: nova tentativa com o erro no prompt, grava a segunda resposta', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(6, 3, 5)
    const pedidos: PedidoChatOllama[] = []
    const chat: FuncaoChatOllama = async (pedido) => {
      pedidos.push(pedido)
      if (pedidos.length === 1) return lote([{ texto: 'Fato errado', pagina: 9, importancia: 'essencial' }])
      return lote([{ texto: 'Fato certo', pagina: 4, importancia: 'essencial' }])
    }
    await criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id))

    expect(pedidos).toHaveLength(2)
    expect(conteudo(pedidos[1])).toContain('página 9 fora do lote')
    expect(listar_fatos(tmp.banco, id).map((f) => f.texto)).toEqual(['Fato certo'])
  })

  it('dois lotes e cancelamento depois do primeiro: os fatos anteriores ficam intactos', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(2, 1, 2, 7000)
    gravar_fatos(tmp.banco, id, [{ texto: 'Antigo', pagina: 1, importancia: 'essencial', personagens: [] }])
    const controle = new AbortController()
    const pedidos: PedidoChatOllama[] = []
    const chat: FuncaoChatOllama = async (pedido) => {
      pedidos.push(pedido)
      const paginas = paginas_do_pedido(pedido)
      if (pedidos.length === 1) controle.abort()
      return lote([{ texto: `Novo ${paginas[0]}`, pagina: paginas[0], importancia: 'essencial' }], pedidos.length)
    }
    await expect(criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id, controle.signal)))
      .rejects.toBeInstanceOf(ErroOperacional)

    expect(paginas_do_pedido(pedidos[0])).toEqual([1])
    expect(listar_fatos(tmp.banco, id).map((f) => f.texto)).toEqual(['Antigo'])
  })

  it('dois lotes: o segundo prompt leva o resumo e o elenco do primeiro', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(2, 1, 2, 7000)
    const pedidos: PedidoChatOllama[] = []
    const chat: FuncaoChatOllama = async (pedido) => {
      pedidos.push(pedido)
      const p = paginas_do_pedido(pedido)[0]
      return lote([{ texto: `Fato ${p}`, pagina: p, importancia: 'essencial' }], pedidos.length)
    }
    await criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id))

    expect(pedidos.map(paginas_do_pedido)).toEqual([[1], [2]])
    expect(conteudo(pedidos[1])).toContain('Resumo do lote 1.')
    expect(conteudo(pedidos[1])).toContain('Pessoa 1')
    expect(listar_fatos(tmp.banco, id).map((f) => f.texto)).toEqual(['Fato 1', 'Fato 2'])
  })

  it('duas respostas inválidas: erro e nada gravado', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(6, 3, 5)
    const chat: FuncaoChatOllama = async () => resposta({ ok: false })
    await expect(criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id)))
      .rejects.toBeInstanceOf(ErroOperacional)
    expect(listar_fatos(tmp.banco, id)).toEqual([])
  })

  it('sem documento: ErroOperacional pedindo o envio do documento', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const chat: FuncaoChatOllama = async () => { throw new Error('não deveria chamar') }
    await expect(criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id)))
      .rejects.toThrow(/documento/i)
  })

  it('pede o modelo do sistema, não o do projeto', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(3, 1, 3)
    definir_config(tmp.banco, 'ollama_modelo', 'modelo-do-sistema')
    const pedidos: PedidoChatOllama[] = []
    const chat: FuncaoChatOllama = async (pedido) => {
      pedidos.push(pedido)
      return lote([{ texto: 'Um fato.', pagina: 1, importancia: 'essencial' }])
    }
    await criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id))
    expect(pedidos.length).toBeGreaterThan(0)
    expect(new Set(pedidos.map((p) => p.model))).toEqual(new Set(['modelo-do-sistema']))
  })

  it('sem modelo gravado: erro com a sugestão e nenhum pedido sai', async () => {
    tmp = banco_temporario()
    const id = projeto_com_paginas(3, 1, 3)
    definir_config(tmp.banco, 'ollama_modelo', '')
    const chat: FuncaoChatOllama = async () => { throw new Error('não deveria chamar') }
    await expect(criar_manipulador_extrair_fatos({ banco: tmp.banco, chat })(apoio(id)))
      .rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
  })
})
