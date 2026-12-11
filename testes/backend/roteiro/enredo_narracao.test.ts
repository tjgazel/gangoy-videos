// documento-por-paginas · 1.9 · D11: o servidor confere se o trecho do bloco foi narrado por inteiro
// (spec documento-historia, "Narração completa do trecho"). Banco temporário real e Ollama fake.
import { afterEach, describe, expect, it } from 'vitest'
import { frases_faltando, gerar_cenas_episodio, gerar_plano } from '../../../backend/roteiro/enredo'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'
import { definir_duracao_formato } from '../../apoio/formato_padrao'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

const P1 = 'Ana encontrou o mapa velho na gaveta. Bento riu muito da ideia.'
const P2 = 'Os dois atravessaram o campo até o moinho. O cadeado rangeu ao abrir.'
const TRECHO = `${P1}\n\n${P2}`

type CenaResp = { descricao: string; texto_fala: string }
const cena = (descricao: string, texto_fala: string): CenaResp => ({ descricao, texto_fala })

const conteudo = (pedido: PedidoChatOllama): string => pedido.messages.map((m) => m.content).join('\n')

// Fase 1 (lote "=== EPISÓDIO n ===") devolve 1 episódio; a fase 2 devolve, em ordem, as respostas dadas.
function chat_fake_narracao(respostas: CenaResp[][]): { chat: FuncaoChatOllama; pedidos: PedidoChatOllama[] } {
  const pedidos: PedidoChatOllama[] = []
  let proxima = 0
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const numeros = [...conteudo(pedido).matchAll(/=== EPISÓDIO (\d+) ===/g)].map((m) => Number(m[1]))
    const corpo = numeros.length > 0
      ? {
          ok: true, resumo: 'Enredo.', personagens: [],
          episodios: numeros.map((n) => ({ numero: n, titulo: `Ep ${n}`, resumo: `Resumo ${n}` })),
        }
      : {
          ok: true,
          cenas: respostas[Math.min(proxima++, respostas.length - 1)].map((c, i) => ({
            ordem: i + 1, descricao: c.descricao, texto_fala: c.texto_fala, falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5,
          })),
        }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

async function gerar(seguir: number, respostas: CenaResp[][]) {
  tmp = banco_temporario()
  const id = projeto_de_teste(tmp.banco)
  tmp.banco
    .prepare('UPDATE projetos SET documento_historia = ?, modo_documento = ? WHERE id = ?')
    .run(TRECHO, seguir ? 'integral' : 'inspiracao', id)
  definir_duracao_formato(tmp.banco, id, 3)
  const fake = chat_fake_narracao(respostas)
  const deps = { chat: fake.chat }
  await gerar_plano(tmp.banco, id, deps)
  aprovar_pacotes_de_teste(tmp.banco, id)
  await gerar_cenas_episodio(tmp.banco, id, 1, deps)
  const falas = (tmp.banco
    .prepare('SELECT texto_fala FROM cenas WHERE projeto_id = ? ORDER BY ordem')
    .all(id) as Array<{ texto_fala: string }>).map((l) => l.texto_fala)
  const { frases_faltando: faltando } = tmp.banco
    .prepare('SELECT frases_faltando FROM episodios WHERE projeto_id = ? AND numero = 1')
    .get(id) as { frases_faltando: number }
  return { pedidos: fake.pedidos.slice(1), falas, faltando }
}

const COMPLETO = [
  cena('Ana no quarto', 'Ana encontrou o mapa velho na gaveta.'),
  cena('Bento ri', 'Bento riu muito da ideia.'),
  cena('Campo', 'Os dois atravessaram o campo até o moinho.'),
  cena('Moinho', 'O cadeado rangeu ao abrir.'),
]
const SO_P1 = [
  cena('Ana no quarto', 'Ana encontrou o mapa velho na gaveta.'),
  cena('Bento ri', 'Bento riu muito da ideia.'),
  cena('Campo', ''),
  cena('Moinho', ''),
]

describe('frases_faltando', () => {
  it('diferenças de maiúsculas, espaços, aspas e travessões contam como presentes', () => {
    const trecho = '— “Ana encontrou   o MAPA velho!” Bento riu muito da ideia…'
    const falas = ['ana encontrou o mapa velho', 'bento  riu muito - da ideia']
    expect(frases_faltando(trecho, falas)).toEqual([])
  })

  it('frase de até 3 palavras não conta e frase ausente é devolvida', () => {
    const trecho = 'Ana correu. Os dois atravessaram o campo até o moinho.\nO cadeado rangeu ao abrir?'
    expect(frases_faltando(trecho, ['Ana encontrou o mapa.'])).toEqual([
      'Os dois atravessaram o campo até o moinho.',
      'O cadeado rangeu ao abrir?',
    ])
  })

  it('linha quebrada do PDF dentro do parágrafo e pontuação diferente contam como presentes', () => {
    const trecho = 'O cadeado rangeu, resistiu e por fim\nabriu. Davi disse que o canal ficava atrás do bosque, tomado\npelo mato.'
    const falas = ['O cadeado rangeu, resistiu e, por fim, abriu!', 'Davi disse que o canal ficava atrás do bosque tomado pelo mato']
    expect(frases_faltando(trecho, falas)).toEqual([])
  })

  it('diálogo: a fala conta, a indicação de quem fala ("disse Bia") é dispensada', () => {
    const trecho = '— Você acha que ainda funciona? — perguntou Davi, olhando a chave.\n- Só tem um jeito de saber - disse Bia.'
    expect(frases_faltando(trecho, ['Você acha que ainda funciona?', 'Só tem um jeito de saber'])).toEqual([])
    expect(frases_faltando(trecho, [])).toEqual(['Você acha que ainda funciona?', 'Só tem um jeito de saber'])
  })
})

describe('enredo_narracao · Narração completa do trecho', () => {
  it('Narração que faltou é pedida de novo', async () => {
    const r = await gerar(1, [SO_P1, COMPLETO])
    expect(r.pedidos).toHaveLength(2)
    const segundo = conteudo(r.pedidos[1])
    expect(segundo).toContain('Os dois atravessaram o campo até o moinho')
    expect(segundo).toContain('O cadeado rangeu ao abrir')
    expect(segundo).toMatch(/narrador/)
    expect(segundo).toMatch(/nenhuma cena/i)
    expect(r.falas).toEqual(COMPLETO.map((c) => c.texto_fala))
    expect(r.faltando).toBe(0)
  })

  it('Falta mesmo depois da nova tentativa: grava o bloco e conta as frases', async () => {
    const r = await gerar(1, [SO_P1, SO_P1])
    expect(r.pedidos).toHaveLength(2)
    expect(r.falas).toEqual(SO_P1.map((c) => c.texto_fala))
    expect(r.faltando).toBe(2)
  })

  it('Modo inspiração não confere', async () => {
    const r = await gerar(0, [[cena('Resumo', 'Os dois foram ao moinho.')]])
    expect(r.pedidos).toHaveLength(1)
    expect(r.faltando).toBe(0)
  })
})
