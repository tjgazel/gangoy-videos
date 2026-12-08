// voz-provedores · 1.1 · Id qualificado e normalização (spec voz-tts — 'Lista de vozes
// disponíveis' e 'Resolução de voz por projeto e cena'; design D1).
// Formato: `kokoro/<id>` e `eleven/<voice_id>`; o primeiro `/` separa o provedor e o
// resto é o id nativo (pode conter `:` da mistura e `@` do ajuste). Id sem `/` é legado
// e vale como Kokoro.
import { describe, expect, it } from 'vitest'
import {
  escolher_voz,
  genero_da_voz,
  id_para_assinatura,
  normalizar_id,
  PROVEDORES_VOZ,
  separar_provedor,
} from '../backend/modulos/voz'

describe('separar_provedor', () => {
  it('separa Kokoro e ElevenLabs no primeiro /', () => {
    expect(separar_provedor('kokoro/pf_dora')).toEqual({ provedor: 'kokoro', id: 'pf_dora' })
    expect(separar_provedor('eleven/abc123')).toEqual({ provedor: 'eleven', id: 'abc123' })
  })

  it('id sem / é legado e vale como Kokoro', () => {
    expect(separar_provedor('pf_dora')).toEqual({ provedor: 'kokoro', id: 'pf_dora' })
  })

  it('mantém : e + da mistura e @ do ajuste no id nativo', () => {
    expect(separar_provedor('kokoro/pf_dora:60+if_sara:40')).toEqual({ provedor: 'kokoro', id: 'pf_dora:60+if_sara:40' })
    expect(separar_provedor('kokoro/pm_alex@tom+3')).toEqual({ provedor: 'kokoro', id: 'pm_alex@tom+3' })
    expect(separar_provedor('eleven/abc:def')).toEqual({ provedor: 'eleven', id: 'abc:def' })
  })

  // vozes-gratis · 2.1 · D4 · Terceiro provedor; prefixo desconhecido é erro, não Kokoro.
  it('separa o VoxCPM2 no primeiro /', () => {
    expect(separar_provedor('voxcpm/abc')).toEqual({ provedor: 'voxcpm', id: 'abc' })
  })

  it('recusa prefixo desconhecido com mensagem em pt-BR', () => {
    expect(() => separar_provedor('azure/x')).toThrow('Provedor de voz desconhecido: azure')
  })

  it('PROVEDORES_VOZ lista os três provedores', () => {
    expect([...PROVEDORES_VOZ]).toEqual(['kokoro', 'eleven', 'voxcpm'])
  })
})

describe('normalizar_id', () => {
  it('qualifica o id legado como Kokoro', () => {
    expect(normalizar_id('pf_dora')).toBe('kokoro/pf_dora')
    expect(normalizar_id('pf_dora:60+if_sara:40')).toBe('kokoro/pf_dora:60+if_sara:40')
  })

  it('id já qualificado passa igual', () => {
    expect(normalizar_id('kokoro/pf_dora')).toBe('kokoro/pf_dora')
    expect(normalizar_id('eleven/abc123')).toBe('eleven/abc123')
  })
})

describe('id_para_assinatura', () => {
  it('remove só o prefixo kokoro/ para preservar a assinatura antiga', () => {
    expect(id_para_assinatura('pf_dora')).toBe('pf_dora')
    expect(id_para_assinatura('kokoro/pf_dora')).toBe('pf_dora')
    expect(id_para_assinatura('kokoro/pf_dora@tom+3')).toBe('pf_dora@tom+3')
    expect(id_para_assinatura('kokoro/pf_dora:60+if_sara:40')).toBe('pf_dora:60+if_sara:40')
  })

  it('mantém o prefixo eleven/ para invalidar a cena ao trocar de provedor', () => {
    expect(id_para_assinatura('eleven/abc123')).toBe('eleven/abc123')
  })
})

describe('genero_da_voz com id qualificado', () => {
  it('olha o 2º caractere do id nativo', () => {
    expect(genero_da_voz('kokoro/pf_dora')).toBe('feminino')
    expect(genero_da_voz('kokoro/pm_alex@tom+3')).toBe('masculino')
    expect(genero_da_voz('kokoro/xx')).toBeNull()
    expect(genero_da_voz('eleven/abc123')).toBeNull()
  })
})

describe('escolher_voz com id qualificado', () => {
  const banco = ['kokoro/pf_dora', 'kokoro/pf_ana', 'kokoro/pm_alex']

  it('devolve o candidato como recebido (qualificado)', () => {
    expect(escolher_voz(banco, 'feminino', [])).toBe('kokoro/pf_dora')
    expect(escolher_voz(banco, 'feminino', ['kokoro/pf_dora'])).toBe('kokoro/pf_ana')
  })

  it('filtra o prefixo p e compara narrador/vozes em uso pelo id nativo', () => {
    expect(escolher_voz(['af', 'kokoro/pf_dora', 'kokoro/pm_alex'], 'feminino', [])).toBe('kokoro/pf_dora')
    expect(escolher_voz(banco, 'feminino', [], 'pf_dora')).toBe('kokoro/pf_ana')
    expect(escolher_voz(banco, 'feminino', ['pf_dora'])).toBe('kokoro/pf_ana')
    expect(escolher_voz(['kokoro/pf_dora'], 'feminino', [], 'pf_dora')).toBe('kokoro/pf_dora')
  })

  it('mantém a faixa etária da voz derivada qualificada', () => {
    const b = ['kokoro/pm_alex', 'kokoro/pm_alex@tom+3']
    expect(escolher_voz(b, 'masculino', [], undefined, 'crianca')).toBe('kokoro/pm_alex@tom+3')
  })

  it('não confunde kokoro/abc com eleven/abc (identidade qualificada)', () => {
    const b = ['kokoro/abc', 'eleven/abc']
    expect(escolher_voz(b, null, [], 'kokoro/abc')).toBe('eleven/abc')
    expect(escolher_voz(b, null, ['kokoro/abc'])).toBe('eleven/abc')
  })
})
