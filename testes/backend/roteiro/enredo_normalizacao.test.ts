// episodios-e-documento · 4.7 · Normalização e nova tentativa na fase 2 (spec episodios,
// "Normalização e nova tentativa na fase 2" e "Nova tentativa quando a fala não cabe"; spec
// enredo-cenas, "Resposta inválida"). Banco temporário real e Ollama fake com respostas em sequência.
import { afterEach, describe, expect, it } from 'vitest'
import {
  dividir_fala, gerar_cenas_bloco, gerar_plano, listar_cenas, normalizar_resposta_episodio, type FuncaoChatOllama,
} from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { criar_personagem, listar_personagens } from '../../../backend/personagens/personagens'
import { dados_formato_padrao_teste, origem_campos_padrao_teste } from '../../apoio/formato_padrao'
import { banco_temporario, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

let tmp: BancoTemporario | undefined
afterEach(() => {
  tmp?.fechar()
  tmp = undefined
})

// Fake sequencial: a 1ª chamada devolve o plano (1 episódio); a k-ésima seguinte devolve `fase2[k-1]`.
function chat_sequencial(fase2: unknown[]): { chat: FuncaoChatOllama; pedidos: PedidoChatOllama[] } {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const corpo = pedidos.length === 1
      ? { ok: true, enredo: 'Enredo de teste.', personagens: [], episodios: episodios_fake(1) }
      : fase2[Math.min(pedidos.length - 2, fase2.length - 1)]
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

const cena = (i: number, extra: Record<string, unknown> = {}) => ({
  ordem: i, descricao: `C${i}`, texto_fala: `Fala ${i}.`, falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5, ...extra,
})

// formatos · 3.3: o ritmo (ppm) e o tipo de fala vêm do formato da série; `movimento` limita a cena a 6 s.
interface OpcoesFormato { modo?: 'ken_burns' | 'movimento'; ppm?: number; falas?: 'dialogo' | 'so_narrador' }

async function preparar(fase2: unknown[], opcoes: OpcoesFormato = {}) {
  tmp = banco_temporario()
  const id = projeto_de_teste(tmp!.banco)
  const dados = dados_formato_padrao_teste()
  dados.forma.ppm = opcoes.ppm ?? 150
  dados.falas = opcoes.falas ?? 'dialogo'
  tmp!.banco.prepare('UPDATE projetos SET formato = ?, modo_video = ? WHERE id = ?')
    .run(JSON.stringify({ dados, origem_campos: origem_campos_padrao_teste() }), opcoes.modo ?? 'movimento', id)
  const fake = chat_sequencial(fase2)
  const deps = { chat: fake.chat }
  await gerar_plano(tmp!.banco, id, deps)
  aprovar_pacotes_de_teste(tmp!.banco, id)
  return { id, deps, pedidos: fake.pedidos }
}

describe('enredo_normalizacao · Normalização e nova tentativa na fase 2', () => {
  it('Duração ajustada: 7, 2, 4,6 e fala de 12 palavras com 3 viram 7, 3, 5 e 6 (ppm 150; ken_burns aceita até 12, movimento recusa o 7)', async () => {
    const doze = 'um dois tres quatro cinco seis sete oito nove dez onze doze'
    const resposta = {
      ok: true,
      cenas: [
        cena(1, { duracao_s: 7 }),
        cena(2, { duracao_s: 2 }),
        cena(3, { duracao_s: 4.6 }),
        cena(4, { duracao_s: 3, texto_fala: doze }),
      ],
    }
    const { id, deps, pedidos } = await preparar([resposta], { modo: 'ken_burns' })
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp!.banco, id).map((c) => c.duracao_s)).toEqual([7, 3, 5, 6])
    expect(pedidos).toHaveLength(2)
  })

  it('ppm maior encurta o piso: a mesma fala de 12 palavras a 200 ppm vira 5 s', () => {
    const doze = 'um dois tres quatro cinco seis sete oito nove dez onze doze'
    const r = normalizar_resposta_episodio({ cenas: [cena(1, { duracao_s: 3, texto_fala: doze })] }, 6, 6, 200) as { cenas: Array<{ duracao_s: number }> }
    expect(r.cenas[0].duracao_s).toBe(5)
  })

  it('Rubrica removida: a fala "— Conheço, sim — respondeu a avó." é gravada como "Conheço, sim."', async () => {
    const { id, deps } = await preparar([{ ok: true, cenas: [cena(1, { texto_fala: '— Conheço, sim — respondeu a avó.' })] }])
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp!.banco, id).map((c) => c.texto_fala)).toEqual(['Conheço, sim.'])
  })

  it('texto_fala ausente vira "" (e null também)', async () => {
    const { texto_fala: _t, ...sem_fala } = cena(1)
    const { id, deps } = await preparar([{ ok: true, cenas: [sem_fala, cena(2, { texto_fala: null })] }])
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp!.banco, id).map((c) => c.texto_fala)).toEqual(['', ''])
  })

  it('normalizar_resposta_episodio aceita duração em string e descarta chaves desconhecidas', () => {
    const r = normalizar_resposta_episodio({ ok: true, cenas: [{ descricao: 'x', duracao_s: '4.4', extra: 1 }, 'lixo'] })
    expect(r).toEqual({ ok: true, cenas: [{ descricao: 'x', duracao_s: 4, texto_fala: '' }, 'lixo'] })
    expect(normalizar_resposta_episodio(null)).toBeNull()
  })

  it('Nova tentativa corrige: 1ª cena sem descricao, 2ª correta é gravada e o 2º prompt cita o erro', async () => {
    const { descricao: _d, ...sem_descricao } = cena(1)
    const ruim = { ok: true, cenas: [sem_descricao] }
    const boa = { ok: true, cenas: [cena(1, { descricao: 'Corrigida' })] }
    const { id, deps, pedidos } = await preparar([ruim, boa])
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp!.banco, id).map((c) => c.descricao)).toEqual(['Corrigida'])
    expect(pedidos).toHaveLength(3)
    const segundo = pedidos[2].messages[0].content
    expect(segundo).toContain('A resposta anterior foi recusada por:')
    expect(segundo).toContain('descricao')
    expect(segundo).toContain(pedidos[1].messages[0].content)
  })

  it('Fala longa dividida: 24 palavras em duas frases (ppm 150, movimento, máximo 15) viram duas cenas seguidas', async () => {
    const f1 = Array.from({ length: 12 }, (_, i) => `a${i}`).join(' ') + '.'
    const f2 = Array.from({ length: 12 }, (_, i) => `b${i}`).join(' ') + '.'
    const longa = cena(1, { texto_fala: `${f1} ${f2}`, falante: 'Dora', prompt_visual: 'pv' })
    const { id, deps, pedidos } = await preparar([{ ok: true, cenas: [longa, cena(2)] }])
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    const cenas = listar_cenas(tmp!.banco, id)
    expect(pedidos).toHaveLength(2)
    expect(cenas.map((c) => c.texto_fala)).toEqual([f1, f2, 'Fala 2.'])
    expect(cenas.map((c) => c.ordem)).toEqual([1, 2, 3])
    expect(cenas[0].falante).toBe(cenas[1].falante)
    expect(cenas[0].descricao).toBe(cenas[1].descricao)
    expect(cenas.every((c) => c.duracao_s >= 3)).toBe(true)
    expect(cenas.map((c) => c.variacao)).toEqual([0, 1, 0])
  })

  it('normalizar_resposta_episodio numera as partes da fala longa com variacao 0, 1', () => {
    const f1 = Array.from({ length: 12 }, (_, i) => `a${i}`).join(' ') + '.'
    const f2 = Array.from({ length: 12 }, (_, i) => `b${i}`).join(' ') + '.'
    const r = normalizar_resposta_episodio({ cenas: [cena(1, { texto_fala: `${f1} ${f2}` }), cena(2)] }) as { cenas: Array<Record<string, unknown>> }
    expect(r.cenas.map((c) => c.variacao)).toEqual([0, 1, undefined])
  })

  it('Cena com chave extra é aceita sem a chave', async () => {
    const { id, deps, pedidos } = await preparar([{ ok: true, cenas: [cena(1, { humor: 'triste' })] }])
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    expect(pedidos).toHaveLength(2)
    expect(listar_cenas(tmp!.banco, id)).toHaveLength(1)
    expect(normalizar_resposta_episodio({ ok: true, cenas: [cena(1, { humor: 'x' })] })).toEqual({
      ok: true, cenas: [cena(1)],
    })
  })

  it('dividir_fala: fim de frase, vírgula, sem pontuação e fala curta intacta (limite em palavras)', () => {
    const grupo = (c: string, n: number) => Array.from({ length: n }, (_, i) => `${c}${i}`).join(' ')
    const f1 = grupo('a', 10) + '.'
    const f2 = grupo('b', 10) + '!'
    expect(dividir_fala(`${f1} ${f2}`, 15)).toEqual([f1, f2])
    const v1 = grupo('c', 10) + ','
    const v2 = grupo('d', 10)
    expect(dividir_fala(`${v1} ${v2}`, 15)).toEqual([v1, v2])
    const palavras = grupo('x', 30)
    const partes = dividir_fala(palavras, 15)
    expect(partes.length).toBeGreaterThanOrEqual(2)
    expect(partes.every((p) => p.split(' ').length <= 15)).toBe(true)
    expect(partes.join(' ')).toBe(palavras)
    const curta = grupo('y', 15)
    expect(dividir_fala(curta, 15)).toEqual([curta])
    expect(dividir_fala(`${f1} — ${f2}`, 15)[1]).toBe(f2)
  })

  it('o máximo de palavras vem do ppm: a 100 ppm (máximo 10 em 6 s) 12 palavras são divididas; a 150 ppm não', () => {
    const doze = 'um dois tres quatro, cinco seis sete oito nove dez onze doze'
    const com = (ppm: number) => (normalizar_resposta_episodio({ cenas: [cena(1, { texto_fala: doze })] }, 6, 6, ppm) as { cenas: unknown[] }).cenas.length
    expect(com(100)).toBe(2)
    expect(com(150)).toBe(1)
  })

  it('so_narrador: falante diferente vira narrador antes de gravar, sem criar personagem', async () => {
    const resposta = { ok: true, cenas: [cena(1, { falante: 'Bia' }), cena(2, { falante: 'Rosa' }), cena(3)] }
    const { id, deps } = await preparar([resposta], { falas: 'so_narrador' })
    criar_personagem(tmp!.banco, id, { nome: 'Bia', descricao_visual: 'x' })
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp!.banco, id).map((c) => c.falante)).toEqual(['narrador', 'narrador', 'narrador'])
    expect(listar_personagens(tmp!.banco, id).map((p) => p.nome)).toEqual(['Bia'])
  })

  it('dialogo mantém o falante da cena', async () => {
    const { id, deps } = await preparar([{ ok: true, cenas: [cena(1, { falante: 'Rosa' })] }])
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp!.banco, id)[0].falante).toBe('Rosa')
  })

  it('Resposta inválida duas vezes (cena sem descricao): erro pt-BR com sugestão e nada gravado', async () => {
    const { descricao: _d, ...sem_descricao } = cena(1)
    const { id, deps, pedidos } = await preparar([{ ok: true, cenas: [sem_descricao] }])
    const erro = await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps).catch((e: unknown) => e)
    expect(erro).toMatchObject({ mensagem: expect.stringMatching(/não passou na validação/) })
    expect((erro as { sugestao: string }).sugestao).toBeTruthy()
    expect(pedidos).toHaveLength(3)
    expect(listar_cenas(tmp!.banco, id)).toHaveLength(0)
  })

  it('o prompt da fase 2 pede falas em palavras pelo ppm (15 para 6 s a 150 ppm) e não cita caracteres por fala', async () => {
    const { id, deps, pedidos } = await preparar([{ ok: true, cenas: [cena(1)] }])
    await gerar_cenas_bloco(tmp!.banco, id, 1, 1, deps)
    const p = pedidos[1].messages[0].content
    expect(p).toMatch(/texto_fala com no máximo 15 palavras/)
    expect(p).not.toContain('85 caracteres')
  })
})

// episodios-e-documento · 7.2: o modelo acrescenta cenas visuais e o episódio passa um pouco do
// limite; o servidor encolhe as cenas (sem fala primeiro, até 3 s; depois as faladas, até o tempo
// da fala) antes de recusar.
describe('encaixar_duracoes', () => {
  it('encolhe as cenas sem fala primeiro e para no limite', async () => {
    const { encaixar_duracoes } = await import('../../../backend/roteiro/enredo')
    const cenas = [
      { texto_fala: '', duracao_s: 6 },
      { texto_fala: 'Fala curta de vinte.', duracao_s: 6 },
      { texto_fala: '', duracao_s: 6 },
    ]
    const r = encaixar_duracoes(cenas, 14)
    expect(r.map((c) => c.duracao_s)).toEqual([4, 6, 4])
  })

  it('depois encolhe as faladas até o tempo da fala', async () => {
    const { encaixar_duracoes } = await import('../../../backend/roteiro/enredo')
    const cenas = [
      { texto_fala: '', duracao_s: 6 },
      { texto_fala: 'Fala curta de vinte.', duracao_s: 6 },
    ]
    // fala de 20 caracteres: mínimo ceil(20/15)+1 = 3 s
    expect(encaixar_duracoes(cenas, 6).map((c) => c.duracao_s)).toEqual([3, 3])
  })

  it('não cabendo nem no mínimo, devolve os mínimos (a validação recusa depois)', async () => {
    const { encaixar_duracoes } = await import('../../../backend/roteiro/enredo')
    const cenas = [{ texto_fala: '', duracao_s: 6 }, { texto_fala: '', duracao_s: 6 }]
    expect(encaixar_duracoes(cenas, 5).map((c) => c.duracao_s)).toEqual([3, 3])
  })
})
