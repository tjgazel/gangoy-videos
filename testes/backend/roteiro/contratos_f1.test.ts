// F1 · T-1 · Contratos zod F1 (C-8): validação strict dos esquemas de
// projeto, personagem, cena e resposta de enredo Ollama.
// Rejeição cita o caminho claro do campo (D-1, strict).
import { describe, it, expect } from 'vitest'
import { validar_projeto } from '../../../backend/projetos/esquema_projeto'
import { validar_personagem } from '../../../backend/personagens/esquema_personagem'
import { validar_cena } from '../../../backend/roteiro/esquema_cena'
import { validar_enredo } from '../../../backend/roteiro/esquema_enredo'

describe('C-8 · projeto', () => {
  it('projeto_valido_com_defaults', () => {
    const resultado = validar_projeto({
      titulo: 'Meu Vídeo',
      modelo: 'qwen3.8:27b',
    })
    expect(resultado.valido).toBe(true)
    if (resultado.valido) {
      expect(resultado.valor.resolucao).toBe('720p')
      expect(resultado.valor.duracao_cena_s).toBe(5)
      expect(resultado.valor.num_cenas).toBe(5)
      expect(resultado.valor.descricao).toBe('')
    }
  })

  it('projeto_titulo_curto_rejeita_campo_titulo', () => {
    const resultado = validar_projeto({ titulo: 'a', modelo: 'm' })
    expect(resultado.valido).toBe(false)
    if (!resultado.valido) {
      expect(resultado.problemas.some((p) => p.campo === 'titulo')).toBe(true)
    }
  })

  it('projeto_duracao_cena_fora_range_rejeita', () => {
    // F2 · T-1 · range revisado (design D-7): duracao_cena_s 3-6 s
    expect(validar_projeto({ titulo: 'Titulo', modelo: 'm', duracao_cena_s: 8 }).valido).toBe(false)
    expect(validar_projeto({ titulo: 'Titulo', modelo: 'm', duracao_cena_s: 2 }).valido).toBe(false)
  })

  it('projeto_num_cenas_sem_teto_aceita', () => {
    // episodios-e-documento · 2.1 · teto de 120 removido (piso 0)
    expect(validar_projeto({ titulo: 'Titulo', modelo: 'm', num_cenas: 121 }).valido).toBe(true)
    expect(validar_projeto({ titulo: 'Titulo', modelo: 'm', num_cenas: 120 }).valido).toBe(true)
  })

  it('projeto_chave_desconhecida_rejeita_strict', () => {
    const resultado = validar_projeto({
      titulo: 'Título válido',
      modelo: 'm',
      campo_extravio: 'x',
    })
    expect(resultado.valido).toBe(false)
    if (!resultado.valido) {
      // zod 4: unrecognized_keys → path "(raiz)", nome da chave na mensagem (T-13/F0).
      const citou_chave = resultado.problemas.some(
        (p) => p.campo === 'campo_extravio' || p.mensagem.includes('campo_extravio'),
      )
      expect(citou_chave).toBe(true)
    }
  })
})

describe('C-8 · personagem', () => {
  it('personagem_valido_eh_aceito', () => {
    const resultado = validar_personagem({
      nome: 'Ana',
      descricao_visual: 'Garota ruiva, cabelo longo',
    })
    expect(resultado.valido).toBe(true)
  })

  it('personagem_sem_nome_rejeita_campo_nome', () => {
    const resultado = validar_personagem({ descricao_visual: 'Garota ruiva' })
    expect(resultado.valido).toBe(false)
    if (!resultado.valido) {
      expect(resultado.problemas.some((p) => p.campo === 'nome')).toBe(true)
    }
  })
})

describe('C-8 · cena', () => {
  it('cena_valida_eh_aceita', () => {
    const resultado = validar_cena({
      id: 'abc-123',
      ordem: 1,
      descricao: 'Cena de abertura',
      seed: 'a'.repeat(64),
    })
    expect(resultado.valido).toBe(true)
  })

  it('cena_ordem_zero_rejeita_campo_ordem', () => {
    const resultado = validar_cena({
      id: 'abc',
      ordem: 0,
      descricao: 'desc',
      seed: 'a'.repeat(64),
    })
    expect(resultado.valido).toBe(false)
    if (!resultado.valido) {
      expect(resultado.problemas.some((p) => p.campo === 'ordem')).toBe(true)
    }
  })
})

describe('C-8 · enredo (resposta Ollama)', () => {
  it('enredo_valido_três_cenas_aceito', () => {
    const resultado = validar_enredo({
      ok: true,
      enredo: 'Uma história curta sobre Ana.',
      cenas: [
        { ordem: 1, descricao: 'Ana desperta', texto_fala: 'Acordei com pressa.', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
        { ordem: 2, descricao: 'Ana encontra o objeto', texto_fala: 'Encontrei o objeto.', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
        { ordem: 3, descricao: 'Ana resolve o enigma', texto_fala: 'Resolvi o enigma.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
      ],
    })
    expect(resultado.valido).toBe(true)
  })

  it('enredo_cenas_vazio_rejeita_campo_cenas', () => {
    const resultado = validar_enredo({ ok: true, enredo: 'texto', cenas: [] })
    expect(resultado.valido).toBe(false)
    if (!resultado.valido) {
      expect(resultado.problemas.some((p) => p.campo === 'cenas')).toBe(true)
    }
  })

  it('enredo_cena_ordem_zero_rejeita_campo_ordem', () => {
    const resultado = validar_enredo({
      ok: true,
      enredo: 'texto',
      cenas: [{ ordem: 0, descricao: 'desc' }],
    })
    expect(resultado.valido).toBe(false)
    if (!resultado.valido) {
      expect(resultado.problemas.some((p) => p.campo.includes('ordem'))).toBe(true)
    }
  })
})
