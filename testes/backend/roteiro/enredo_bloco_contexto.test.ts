// roteiro-e-objetos · 1.3 · D3 · Prompt do bloco com momentos e cenas já escritas (spec episodios,
// "Prompt do bloco"). Banco temporário real e Ollama fake; sem Ollama real.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_bloco, gerar_plano, montar_prompt_bloco, REGRA_OBJETOS, trecho_cenas_escritas } from '../../../backend/roteiro/enredo'
import {
  banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario,
} from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

const conteudo = (p: { messages: Array<{ content: string }> }) => p.messages.map((m) => m.content).join('\n')

let tmp: BancoTemporario
afterEach(() => {
  tmp?.fechar()
  tmp = undefined as unknown as BancoTemporario
})

const MOMENTOS = ['caminha na praia', 'encontra o ovo', 'esconde o ovo']

async function bloco_2_depois_do_1() {
  tmp = banco_temporario()
  const id = projeto_de_teste(tmp.banco)
  const fake = chat_fake_fases({
    episodios: episodios_fake(1).map((e) => ({ ...e, momentos: MOMENTOS })),
    cenas_por_episodio: () =>
      Array.from({ length: 5 }, (_, i) => ({ descricao: `Acontecimento ${i + 1} da praia`, texto_fala: `Fala ${i + 1}.` })),
  })
  const deps = { chat: fake.chat }
  await gerar_plano(tmp.banco, id, deps)
  aprovar_pacotes_de_teste(tmp.banco, id)
  await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
  await gerar_cenas_bloco(tmp.banco, id, 1, 2, deps)
  return fake.pedidos
}

describe('enredo_bloco_contexto', () => {
  it('Momentos e cenas já escritas: o prompt do bloco 2 lista os momentos, marca o atual e traz as 5 cenas', async () => {
    const pedidos = await bloco_2_depois_do_1()
    const b2 = conteudo(pedidos[2])
    expect(b2).toContain('Partes do episódio:')
    expect(b2).toMatch(/1\. caminha na praia\r?\n2\. encontra o ovo ← esta parte\r?\n3\. esconde o ovo/)
    expect(b2).toContain('As partes seguintes serão escritas depois: não conte o que acontece nelas.')
    expect(b2).toContain('Cenas já escritas neste episódio (não repita estes acontecimentos):')
    for (let i = 1; i <= 5; i++) expect(b2).toContain(`${i}. Acontecimento ${i} da praia — narrador: "Fala ${i}."`)
    expect(b2).not.toContain('Últimas falas já escritas')
  })

  it('Cenas escritas longas cortadas: até 6.000 caracteres das mais recentes, a última inteira e as antigas fora', () => {
    const cena = (n: number, descricao: string) => ({ ordem: n, descricao, falante: 'narrador', texto_fala: '' })
    const muitas = Array.from({ length: 40 }, (_, i) => cena(i + 1, `Cena${i + 1} ` + 'x'.repeat(290)))
    const trecho = trecho_cenas_escritas(muitas)
    expect(trecho.length).toBeLessThanOrEqual(6000)
    expect(trecho).toContain('Cena40 ')
    expect(trecho).not.toContain('Cena1 ')
    expect(trecho.indexOf('Cena39 ')).toBeLessThan(trecho.indexOf('Cena40 '))
    // A última cena fica inteira mesmo sozinha acima do limite.
    const grande = trecho_cenas_escritas([cena(1, 'antiga'), cena(2, 'y'.repeat(7000))])
    expect(grande).toContain('y'.repeat(7000))
    expect(grande).not.toContain('antiga')
  })

  it('o prompt do bloco contém REGRA_OBJETOS', () => {
    const projeto = { titulo: 'P', descricao: '', enredo: '' }
    const ep = { numero: 1, titulo: 'Ep', resumo: 'Resumo', blocos: null, texto_fonte: null } as never
    const bloco = {
      numero: 1, total: 1, texto: 'm', com_documento: false, falas_recentes: [], alvo_s: 60, limite_s: 90,
      momentos: ['m'], cenas_escritas: [],
    }
    expect(montar_prompt_bloco(projeto, [], ep, undefined, bloco)).toContain(REGRA_OBJETOS)
  })
})
