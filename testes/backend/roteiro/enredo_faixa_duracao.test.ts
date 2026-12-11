// Duração da cena por modo de vídeo (tarefa 1.3): ken_burns aceita 3 a 12 s, movimento 3 a 6 s.
// Banco temporário real e Ollama fake; nunca o Ollama nem o banco reais.
import { afterEach, describe, expect, it } from 'vitest'
import { encaixar_duracoes, gerar_cenas_bloco, gerar_plano, listar_cenas } from '../../../backend/roteiro/enredo'
import { faixa_duracao } from '../../../backend/modelos/visuais'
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

async function projeto_no_modo(modo: 'ken_burns' | 'movimento', cenas_da_chamada: (k: number) => CenaFake[]) {
  const id = projeto_de_teste(tmp.banco)
  tmp.banco.prepare('UPDATE projetos SET modo_video = ? WHERE id = ?').run(modo, id)
  definir_duracao_formato(tmp.banco, id, 10)
  const fake = chat_fake_fases({ episodios: episodios_fake(1, 2), cenas_por_episodio: cenas_da_chamada })
  await gerar_plano(tmp.banco, id, { chat: fake.chat })
  aprovar_pacotes_de_teste(tmp.banco, id)
  return { id, deps: { chat: fake.chat }, pedidos: fake.pedidos }
}

describe('enredo_faixa_duracao · faixa por modo', () => {
  it('faixa_duracao: ken_burns 3 a 12 (pede 4) e movimento 3 a 6 (pede 3)', () => {
    expect(faixa_duracao('ken_burns')).toEqual({ min: 3, max: 12, pedir_min: 4 })
    expect(faixa_duracao('movimento')).toEqual({ min: 3, max: 6, pedir_min: 3 })
  })

  it('Cena longa com movimento suave: ken_burns grava 10 s', async () => {
    tmp = banco_temporario()
    const { id, deps, pedidos } = await projeto_no_modo('ken_burns', () => [{ descricao: 'Longa', duracao_s: 10, texto_fala: '' }])
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(pedidos).toHaveLength(2)
    expect(listar_cenas(tmp.banco, id).map((c) => c.duracao_s)).toEqual([10])
  })

  it('Cena longa com movimento: 10 s é recusada e pedida de novo', async () => {
    tmp = banco_temporario()
    const { id, deps, pedidos } = await projeto_no_modo('movimento', (k) =>
      [{ descricao: 'Cena', duracao_s: k === 1 ? 10 : 5, texto_fala: '' }])
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(pedidos).toHaveLength(3)
    expect(listar_cenas(tmp.banco, id).map((c) => c.duracao_s)).toEqual([5])
  })

  it('o prompt do bloco pede 4 a 12 em ken_burns e 3 a 6 em movimento', async () => {
    tmp = banco_temporario()
    const kb = await projeto_no_modo('ken_burns', () => [{ texto_fala: '' }])
    await gerar_cenas_bloco(tmp.banco, kb.id, 1, 1, kb.deps)
    const texto_kb = kb.pedidos[1].messages.map((m) => m.content).join('\n')
    expect(texto_kb).toContain('inteiro de 4 a 12 segundos')
    const mv = await projeto_no_modo('movimento', () => [{ texto_fala: '' }])
    await gerar_cenas_bloco(tmp.banco, mv.id, 1, 1, mv.deps)
    const texto_mv = mv.pedidos[1].messages.map((m) => m.content).join('\n')
    expect(texto_mv).toContain('inteiro de 3 a 6 segundos')
  })

  it('encaixar_duracoes com máximo 12 mantém a cena acima de 6 s', () => {
    const cenas = [{ texto_fala: '', duracao_s: 10 }, { texto_fala: '', duracao_s: 3 }]
    expect(encaixar_duracoes(cenas, 13, 12).map((c) => c.duracao_s)).toEqual([10, 3])
    expect(encaixar_duracoes(cenas, 10, 12).map((c) => c.duracao_s)).toEqual([7, 3])
  })
})
