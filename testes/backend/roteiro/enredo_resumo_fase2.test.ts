// resumo-fiel-documento · 3.4 · D8 · Fase 2 no modo resumo: o bloco reconta os fatos com o trecho-fonte
// só para consulta, e a conferência invertida recusa nomes e números sem fonte no recorte.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_bloco, gerar_plano, type FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import { gravar_fatos } from '../../../backend/documento/fatos_documento'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'
import { definir_duracao_formato } from '../../apoio/formato_padrao'

let tmp: BancoTemporario | null = null
afterEach(() => { tmp?.fechar(); tmp = null })

const PAGINAS = [
  'Ana encontrou o mapa velho na gaveta. Bento riu muito da ideia.',
  'Os dois atravessaram o campo até o moinho.',
  'O cadeado rangeu e abriu depois de 3 voltas.',
  'Mais tarde Carla chegou de viagem com notícias.',
]
const FATOS = [
  { texto: 'Ana acha um mapa.', pagina: 1 },
  { texto: 'Bento ri da ideia.', pagina: 1 },
  { texto: 'Eles vão ao moinho.', pagina: 2 },
  { texto: 'O cadeado abre.', pagina: 3 },
]

const conteudo = (pedido: PedidoChatOllama): string => pedido.messages.map((m) => m.content).join('\n')

// Fase 1 devolve título e resumo de cada "=== EPISÓDIO n ==="; a fase 2 devolve, em ordem, as falas dadas.
function chat_fake(respostas: string[][]): { chat: FuncaoChatOllama; pedidos: PedidoChatOllama[] } {
  const pedidos: PedidoChatOllama[] = []
  let proxima = 0
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const numeros = [...conteudo(pedido).matchAll(/=== EPISÓDIO (\d+) ===/g)].map((m) => Number(m[1]))
    const corpo = numeros.length > 0
      ? { ok: true, enredo: 'Enredo.', personagens: [], episodios: numeros.map((n) => ({ numero: n, titulo: `Ep ${n}`, resumo: `Resumo ${n}` })) }
      : respostas[Math.min(proxima, respostas.length - 1)][0] === 'INVALIDA'
        ? (proxima++, { ok: true, cenas: [{ ordem: 1 }] })
        : {
          ok: true,
          cenas: respostas[Math.min(proxima++, respostas.length - 1)].map((fala, i) => ({
            ordem: i + 1, descricao: `Cena ${i + 1}`, texto_fala: fala, falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5,
          })),
        }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

async function gerar(respostas: string[][]) {
  tmp = banco_temporario()
  const banco = tmp.banco
  const id = projeto_de_teste(banco)
  const ins = banco.prepare('INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, ?, ?, ?)')
  PAGINAS.forEach((texto, i) => ins.run(id, i + 1, null, texto))
  banco
    .prepare(
      "UPDATE projetos SET documento_historia = 'documento', documento_pagina_inicio = 1, documento_pagina_fim = 4, modo_documento = 'resumo' WHERE id = ?",
    )
    .run(id)
  gravar_fatos(banco, id, FATOS.map((f) => ({ ...f, importancia: 'essencial' as const, personagens: [] })))
  const fake = chat_fake(respostas)
  await gerar_plano(banco, id, { chat: fake.chat })
  aprovar_pacotes_de_teste(banco, id)
  const inicio = fake.pedidos.length
  await gerar_cenas_bloco(banco, id, 1, 1, { chat: fake.chat })
  const falas = (banco.prepare('SELECT texto_fala FROM cenas WHERE projeto_id = ? ORDER BY ordem').all(id) as Array<{ texto_fala: string }>)
    .map((l) => l.texto_fala)
  const ep = banco
    .prepare('SELECT termos_sem_fonte, frases_faltando FROM episodios WHERE projeto_id = ? AND numero = 1')
    .get(id) as { termos_sem_fonte: number; frases_faltando: number }
  return { banco, id, pedidos: fake.pedidos.slice(inicio), falas, ep }
}

const FIEL = ['Então Ana achou um mapa e Bento riu.', 'Os dois foram ao moinho e o cadeado abriu.']

describe('gerar_cenas_bloco · modo resumo', () => {
  it('o prompt lista os fatos do bloco, leva o trecho-fonte das páginas e pede para recontar sem inventar', async () => {
    const r = await gerar([FIEL])
    expect(r.pedidos).toHaveLength(1)
    const prompt = conteudo(r.pedidos[0])
    for (const f of FATOS) expect(prompt).toContain(`[p. ${f.pagina}] ${f.texto}`)
    for (const p of PAGINAS.slice(0, 3)) expect(prompt).toContain(p)
    expect(prompt).not.toContain(PAGINAS[3])
    expect(prompt).toMatch(/outras palavras/)
    expect(prompt).toMatch(/não acrescente nomes, números, datas nem acontecimentos/i)
    expect(prompt).toMatch(/não narre o trecho-fonte por inteiro/i)
    expect(prompt).not.toContain('Nenhuma frase do trecho fica de fora')
  })

  it('termo sem fonte leva a uma nova tentativa que o cita; grava a segunda resposta', async () => {
    const segunda = ['Então Ana e Bento foram ao moinho.']
    const r = await gerar([['Então Ana e Bento foram até Jerusalém.'], segunda])
    expect(r.pedidos).toHaveLength(2)
    const prompt2 = conteudo(r.pedidos[1])
    expect(prompt2).toContain('termos sem fonte no documento: "Jerusalém"')
    expect(prompt2).toContain('Use só nomes e números que aparecem no trecho-fonte')
    expect(r.falas).toEqual(segunda)
    expect(r.ep.termos_sem_fonte).toBe(0)
  })

  it('termo sem fonte mesmo depois da nova tentativa: grava o bloco e conta o termo', async () => {
    const fala = ['O cadeado abriu depois de 40 voltas.']
    const r = await gerar([fala, fala])
    expect(r.pedidos).toHaveLength(2)
    expect(r.falas).toEqual(fala)
    expect(r.ep.termos_sem_fonte).toBe(1)
  })

  it('só nomes do recorte (inclusive de página fora do bloco) não pede nova tentativa', async () => {
    const r = await gerar([['Então Ana achou um mapa, Bento riu e Carla ouviu.', 'Depois de 3 voltas o cadeado abriu.']])
    expect(r.pedidos).toHaveLength(1)
    expect(r.ep.termos_sem_fonte).toBe(0)
  })

  it('modo resumo não confere frases do trecho', async () => {
    const r = await gerar([['Eles saíram.']])
    expect(r.pedidos).toHaveLength(1)
    expect(r.ep.frases_faltando).toBe(0)
  })

  it('regenerar o bloco 1 zera termos_sem_fonte', async () => {
    const fala = ['O cadeado abriu depois de 40 voltas.']
    const r = await gerar([fala, fala, FIEL])
    expect(r.ep.termos_sem_fonte).toBe(1)
    const fake = chat_fake([FIEL])
    await gerar_cenas_bloco(r.banco, r.id, 1, 1, { chat: fake.chat })
    const ep = r.banco.prepare('SELECT termos_sem_fonte FROM episodios WHERE projeto_id = ? AND numero = 1').get(r.id) as { termos_sem_fonte: number }
    expect(ep.termos_sem_fonte).toBe(0)
  })

  it('cena do narrador sem fala leva a uma nova tentativa que pede a narração', async () => {
    const r = await gerar([['Então Ana achou um mapa.', ''], FIEL])
    expect(r.pedidos).toHaveLength(2)
    expect(conteudo(r.pedidos[1])).toContain('cenas do narrador sem "texto_fala"')
    expect(r.falas).toEqual(FIEL)
  })

  it('narrador ainda sem fala depois da nova tentativa: a cena narra a própria descrição', async () => {
    const r = await gerar([['Então Ana achou um mapa.', ''], ['Então Ana achou um mapa.', '  ']])
    expect(r.pedidos).toHaveLength(2)
    expect(r.falas).toEqual(['Então Ana achou um mapa.', 'Cena 2'])
  })

  it('nova tentativa inválida depois de uma resposta válida: grava a primeira, com a descrição no narrador vazio', async () => {
    const r = await gerar([['Então Ana achou um mapa.', ''], ['INVALIDA']])
    expect(r.pedidos).toHaveLength(2)
    expect(r.falas).toEqual(['Então Ana achou um mapa.', 'Cena 2'])
  })
})
