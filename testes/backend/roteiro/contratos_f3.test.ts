// F3 · T-2.2 · Contratos de voz (specs f3-voz-tts: projetos, personagens,
// enredo-cenas): modo_voz/voz_narrador no projeto, voz nula no personagem e
// texto_fala/falante obrigatórios em cada cena do enredo Ollama.
// Rejeição cita o caminho claro do campo (D-1, strict).
import { describe, expect, it } from 'vitest'
import { validar_projeto } from '../../../backend/projetos/esquema_projeto'
import { validar_personagem } from '../../../backend/personagens/esquema_personagem'
import { validar_enredo } from '../../../backend/roteiro/esquema_enredo'
import type { ResultadoValidacao } from '../../../backend/nucleo/validar'

// Campos citados nos problemas de uma rejeição (vazio quando validou).
function campos(r: ResultadoValidacao<unknown>): string[] {
  return r.valido ? [] : r.problemas.map((p) => p.campo)
}

const projeto_base = { titulo: 'Série' }

describe('F3 T-2.2 · projeto — modo de voz', () => {
  it('projeto_com_campos_de_voz_eh_aceito: modo_voz + voz_narrador no valor', () => {
    const r = validar_projeto({ ...projeto_base, modo_voz: 'personagens', voz_narrador: 'pm_alex' })
    expect(r.valido).toBe(true)
    if (r.valido) {
      expect(r.valor.modo_voz).toBe('personagens')
      expect(r.valor.voz_narrador).toBe('pm_alex')
    }
  })

  it('modo_voz_fora_do_enum_rejeita_campo_modovoz', () => {
    const r = validar_projeto({ ...projeto_base, modo_voz: 'xyz' })
    expect(r.valido).toBe(false)
    if (!r.valido) {
      expect(r.problemas.some((p) => p.campo === 'modo_voz')).toBe(true)
    }
  })

  it('projeto_sem_campos_de_voz_aceita_default_narrado_e_deixa_a_narradora_para_a_criacao', () => {
    const r = validar_projeto(projeto_base)
    expect(r.valido).toBe(true)
    if (r.valido) {
      expect(r.valor.modo_voz).toBe('narrado')
      // vozes-ampliadas · 3.3: o narrador padrão depende do idioma do canal e é posto na criação (`projetos.ts`).
      expect(r.valor.voz_narrador).toBeUndefined()
    }
  })

  it('campo_desconhecido_continua_rejeitado_strict', () => {
    const r = validar_projeto({ ...projeto_base, campo_extravio: 'x' })
    expect(r.valido).toBe(false)
    if (!r.valido) {
      // zod 4: unrecognized_keys → chave citada na mensagem (padrão F0 T-13).
      expect(r.problemas.some((p) => p.mensagem.includes('campo_extravio'))).toBe(true)
    }
  })
})

describe('F3 T-2.2 · personagem — voz na criação', () => {
  it('personagem_com_voz_eh_aceito_trazendo_o_valor', () => {
    const r = validar_personagem({
      nome: 'Ana',
      descricao_visual: 'Garota ruiva, cabelo longo',
      voz: 'pf_dora',
    })
    expect(r.valido).toBe(true)
    if (r.valido) expect(r.valor.voz).toBe('pf_dora')
  })

  it('personagem_sem_voz_eh_aceito_com_voz_nula_ou_ausente', () => {
    const r = validar_personagem({
      nome: 'Ana',
      descricao_visual: 'Garota ruiva, cabelo longo',
    })
    expect(r.valido).toBe(true)
    if (r.valido) expect(r.valor.voz == null).toBe(true)
  })
})

describe('F3 T-2.2 · enredo — cena com fala', () => {
  it('enredo_com_cena_valida_incluindo_fala_eh_aceito', () => {
    const r = validar_enredo({
      ok: true,
      enredo: 'Ana encontra o mapa e parte em aventura.',
      cenas: [
        { ordem: 1, descricao: 'Ana encontra o mapa', texto_fala: 'Olha só esse mapa!', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
        { ordem: 2, descricao: 'Atravessam a floresta', texto_fala: 'Vamos com calma.', falante: 'Bruno', prompt_visual: 'a quiet scene', duracao_s: 5 },
      ],
    })
    expect(r.valido).toBe(true)
  })

  it('cena_sem_texto_fala_e_falante_rejeita_citando_ambos', () => {
    const r = validar_enredo({
      ok: true,
      enredo: 'texto',
      cenas: [{ ordem: 1, descricao: 'desc' }],
    })
    expect(r.valido).toBe(false)
    if (!r.valido) {
      expect(campos(r)).toContain('cenas.0.texto_fala')
      expect(campos(r)).toContain('cenas.0.falante')
    }
  })
})
