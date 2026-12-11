// projetos-e-cast · 3.2 · Prompt do enredo: o modelo decide cenas, duração e cast; teto configurável (D-2).
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco, definir_config } from '../../../backend/nucleo/banco'
import { montar_prompt, montar_prompt_lote_documento, montar_prompt_plano, ler_teto_cenas } from '../../../backend/roteiro/enredo'
import type { Personagem } from '../../../backend/personagens/personagens'

const projeto = { titulo: 'Filme', descricao: 'Uma aventura', num_cenas: 5 }

function pers(nome: string, descricao_visual: string): Personagem {
  return { id: nome, projeto_id: 'p', nome, descricao_visual, seed: 'x'.repeat(64), voz: null, genero: null, tipo: 'personagem' as const, faixa_etaria: null, origem: 'usuario', criado_em: 0, descricao_visual_en: null, traducao_desatualizada: false, referencia: { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false } }
}

const pastas: string[] = []
const bancos: Array<{ close(): void }> = []
function banco_novo() {
  const pasta = mkdtempSync(path.join(tmpdir(), 'enredo-prompt-'))
  pastas.push(pasta)
  const banco = abrir_banco(path.join(pasta, 'b.sqlite'))
  bancos.push(banco)
  return banco
}
afterEach(() => { for (const b of bancos.splice(0)) b.close(); for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true }) })

describe('enredo_prompt — montar_prompt', () => {
  it('não fixa a quantidade ("exatamente")', () => {
    expect(montar_prompt(projeto, [])).not.toContain('exatamente')
  })

  it('usa o teto padrão 30 e o teto vindo de config (4)', () => {
    expect(montar_prompt(projeto, [])).toContain('no máximo 30 cenas')
    const banco = banco_novo()
    definir_config(banco, 'enredo_max_cenas', '4')
    expect(montar_prompt(projeto, [], ler_teto_cenas(banco))).toContain('no máximo 4')
  })

  it('pede duracao_s de 3 a 6', () => {
    const p = montar_prompt(projeto, [])
    expect(p).toContain('"duracao_s"')
    expect(p).toMatch(/3 a 6/)
  })

  it('lista as sementes sem visual pedindo "descreva"', () => {
    const p = montar_prompt(projeto, [pers('Ana', ''), pers('Beto', 'homem alto')])
    const linha = p.split('\n').find((l) => l.startsWith('Personagens sem visual')) ?? ''
    expect(linha).toMatch(/descreva[^\n]*Ana/i)
    expect(linha).not.toContain('Beto')
  })

  it('permite personagens novos', () => {
    const p = montar_prompt(projeto, [])
    expect(p).toContain('"personagens"')
    expect(p).toMatch(/novos/)
  })

  it('pede prompt_visual em inglês por cena', () => {
    const p = montar_prompt(projeto, [])
    expect(p).toContain('"prompt_visual"')
    expect(p).toMatch(/inglês/)
  })
})

describe('enredo_prompt — ajuste do usuário (instrucao) nos prompts do plano', () => {
  const projeto = { titulo: 'Teste', descricao: 'Descrição' }
  const linha = 'Ajuste pedido pelo usuário: Faça episódios mais curtos'
  const trechos = [{ numero: 1, texto: 'Trecho do documento.' }]

  it('o prompt do plano (sem documento) contém a linha quando há instrução', () => {
    expect(montar_prompt_plano(projeto, [], 5, 'Faça episódios mais curtos')).toContain(linha)
  })

  it('o prompt do plano sem instrução fica igual ao de antes', () => {
    expect(montar_prompt_plano(projeto, [], 5, undefined)).toBe(montar_prompt_plano(projeto, [], 5))
    expect(montar_prompt_plano(projeto, [])).not.toContain('Ajuste pedido pelo usuário')
  })

  it('o prompt do lote de documento contém a linha quando há instrução', () => {
    const prompt = montar_prompt_lote_documento(projeto, [], '', trechos, true, 'Faça episódios mais curtos')
    expect(prompt).toContain(linha)
  })

  it('o prompt do lote sem instrução fica igual ao de antes', () => {
    expect(montar_prompt_lote_documento(projeto, [], '', trechos, true, undefined))
      .toBe(montar_prompt_lote_documento(projeto, [], '', trechos))
    expect(montar_prompt_lote_documento(projeto, [], '', trechos)).not.toContain('Ajuste pedido pelo usuário')
  })

  // Spec documento-historia: cada lote devolve só os personagens NOVOS; repetir o elenco inteiro a
  // cada lote faz a resposta crescer até ser cortada pelo limite de contexto.
  it('lote pede só os personagens novos, não o elenco inteiro', () => {
    const elenco = [{ nome: 'Adão', descricao_visual: 'homem de barba' }]
    const prompt = montar_prompt_lote_documento(projeto, elenco, '', trechos)
    expect(prompt).toContain('Adão — homem de barba')
    expect(prompt).toMatch(/só os personagens que aparecem pela primeira vez/i)
    expect(prompt).not.toMatch(/inclusive os já cadastrados/)
  })
})

describe('enredo_prompt — ler_teto_cenas', () => {
  it('padrão 30 sem config', () => {
    expect(ler_teto_cenas(banco_novo())).toBe(30)
  })

  it.each([['abc', 30], ['0', 30], ['500', 120], ['-3', 30], ['4', 4]])('valor %s → %i', (valor, esperado) => {
    const banco = banco_novo()
    definir_config(banco, 'enredo_max_cenas', valor)
    expect(ler_teto_cenas(banco)).toBe(esperado)
  })
})

// A ficha precisa da aparência para o personagem sair igual em todas as imagens: "Lavrador, filho de
// Adão e Eva" diz o papel, não como desenhar. Todo prompt que cria ficha leva a mesma regra.
describe('regra de aparência da ficha', () => {
  it('plano, lote do documento, bloco e prompt antigo pedem aparência física, nunca papel', async () => {
    const enredo = await import('../../../backend/roteiro/enredo')
    const { REGRA_APARENCIA } = enredo
    expect(REGRA_APARENCIA).toMatch(/idade aproximada/)
    expect(REGRA_APARENCIA).toMatch(/nunca o papel na história nem o parentesco/i)
    expect(REGRA_APARENCIA).toMatch(/crie uma aparência coerente/)
    const trechos = [{ numero: 1, texto: 'Trecho.' }]
    const bloco = { numero: 1, total: 1, texto: 'Momento 1.', com_documento: false, falas_recentes: [], alvo_s: 60, limite_s: 90 }
    const ep = { numero: 1, titulo: 'Ep', resumo: 'Resumo', blocos: ['Momento 1.'], texto_fonte: null } as never
    const prompts = [
      enredo.montar_prompt_plano(projeto, []),
      enredo.montar_prompt_lote_documento(projeto, [], '', trechos),
      enredo.montar_prompt_bloco(projeto as never, [], ep, undefined, bloco),
      montar_prompt(projeto, [{ nome: 'Caim', descricao_visual: '' } as never]),
    ]
    for (const p of prompts) expect(p).toContain(REGRA_APARENCIA)
  })
})
