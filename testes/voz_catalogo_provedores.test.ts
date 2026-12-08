// voz-provedores · 1.2 · Catálogo unificado (spec voz-tts — 'Lista de vozes disponíveis';
// design D2). `catalogo_vozes` junta provedores na ordem recebida e vozes na ordem de
// cada provedor, qualifica o id (`<provedor>/<id nativo>`) e nunca lança: provedor vazio
// ou com erro vira aviso, sem derrubar os outros. `provedor_kokoro` embrulha
// `listar_vozes` (que continua devolvendo ids nativos) e marca idioma/origem.
import { describe, expect, it } from 'vitest'
import { catalogo_vozes, type ProvedorVoz, type VozProvedor } from '../backend/modulos/provedores_voz'
import { provedor_kokoro, type FuncaoListarVozes } from '../backend/modulos/servico_tts'

const AVISO_KOKORO = 'Kokoro indisponível no teste.'
const AVISO_ELEVEN = 'ElevenLabs indisponível no teste.'

// Provedor fake: listar devolve a lista (ou lança) e os metadados são fixos.
function provedor(nome: 'kokoro' | 'eleven', listar: () => Promise<VozProvedor[]> | VozProvedor[], extra: Partial<ProvedorVoz> = {}): ProvedorVoz {
  return {
    nome,
    aviso_indisponivel: nome === 'kokoro' ? AVISO_KOKORO : AVISO_ELEVEN,
    listar: async () => listar(),
    custo_creditos_por_caractere: nome === 'kokoro' ? 0 : 0.5,
    modelo_padrao: nome === 'kokoro' ? 'kokoro' : 'eleven_multilingual_v2',
    ...extra,
  }
}

describe('catalogo_vozes', () => {
  it('junta dois provedores na ordem recebida, com id qualificado e metadados', async () => {
    const kokoro = provedor('kokoro', () => [
      { id: 'pf_dora', nome: 'Dora', idioma: 'pt-BR', genero: 'feminino' as const, faixa_etaria: 'adulto' as const, origem: 'original' as const },
    ])
    const eleven = provedor('eleven', () => [
      { id: 'abc123', nome: 'Ana', idioma: 'pt-BR', genero: 'feminino' as const, faixa_etaria: 'adulto' as const, origem: 'biblioteca' as const },
    ])

    const { vozes, avisos } = await catalogo_vozes([kokoro, eleven])

    expect(avisos).toEqual([])
    expect(vozes.map((v) => v.id)).toEqual(['kokoro/pf_dora', 'eleven/abc123'])
    expect(vozes[0]).toMatchObject({
      id: 'kokoro/pf_dora',
      provedor: 'kokoro',
      voice_id: 'pf_dora',
      nome: 'Dora',
      idioma: 'pt-BR',
      genero: 'feminino',
      faixa_etaria: 'adulto',
      origem: 'original',
      disponivel: true,
      custo_creditos_por_caractere: 0,
      modelo_padrao: 'kokoro',
    })
    expect(vozes[1]).toMatchObject({
      id: 'eleven/abc123',
      provedor: 'eleven',
      voice_id: 'abc123',
      nome: 'Ana',
      origem: 'biblioteca',
      disponivel: true,
      custo_creditos_por_caractere: 0.5,
      modelo_padrao: 'eleven_multilingual_v2',
    })
  })

  it('preserva origem clonada/design do ElevenLabs (não cai no default original)', async () => {
    const eleven = provedor('eleven', () => [
      { id: 'clone_1', nome: 'Minha voz clonada', origem: 'clonada' as const },
      { id: 'design_1', nome: 'Voz de design', origem: 'design' as const },
    ])

    const { vozes } = await catalogo_vozes([eleven])

    expect(vozes.map((v) => [v.id, v.origem])).toEqual([
      ['eleven/clone_1', 'clonada'],
      ['eleven/design_1', 'design'],
    ])
  })

  it('provedor vazio não derruba o outro e gera aviso', async () => {
    const kokoro = provedor('kokoro', () => [{ id: 'pf_dora', nome: 'Dora' }])
    const eleven = provedor('eleven', () => [])

    const { vozes, avisos } = await catalogo_vozes([kokoro, eleven])

    expect(vozes.map((v) => v.id)).toEqual(['kokoro/pf_dora'])
    expect(avisos).toEqual([AVISO_ELEVEN])
  })

  it('provedor que lança vira aviso, preservando os demais', async () => {
    const kokoro = provedor('kokoro', () => [{ id: 'pf_dora', nome: 'Dora' }])
    const eleven = provedor('eleven', () => Promise.reject(new Error('sem chave')))

    const { vozes, avisos } = await catalogo_vozes([kokoro, eleven])

    expect(vozes.map((v) => v.id)).toEqual(['kokoro/pf_dora'])
    expect(avisos).toEqual([AVISO_ELEVEN])
  })

  it('sem provedores: lista vazia e um aviso geral em pt-BR', async () => {
    const { vozes, avisos } = await catalogo_vozes([])

    expect(vozes).toEqual([])
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatch(/provedor|Kokoro|ElevenLabs/i)
  })

  it('id legado sem prefixo vira kokoro/<id>', async () => {
    const kokoro = provedor('kokoro', () => [{ id: 'pf_dora', nome: 'Dora' }])

    const { vozes } = await catalogo_vozes([kokoro])

    expect(vozes).toHaveLength(1)
    expect(vozes[0]).toMatchObject({ id: 'kokoro/pf_dora', provedor: 'kokoro', voice_id: 'pf_dora' })
  })

  it('aplica o padrão quando o provedor não informa metadados', async () => {
    const kokoro = provedor('kokoro', () => [{ id: 'xf_voz', nome: 'Sem metadados' }])

    const { vozes } = await catalogo_vozes([kokoro])

    expect(vozes[0]).toMatchObject({ idioma: null, genero: null, faixa_etaria: 'adulto', origem: 'original' })
  })
})

describe('provedor_kokoro', () => {
  it('qualifica idioma/origem e inclui as vozes derivadas por idade como ajuste', async () => {
    const fake: FuncaoListarVozes = () => [
      { id: 'pf_dora', nome: 'Dora' },
      { id: 'pm_alex', nome: 'Alex' },
      { id: 'if_sara', nome: 'Sara' },
    ]

    const { vozes, avisos } = await catalogo_vozes([provedor_kokoro(fake)])
    const por_id = new Map(vozes.map((v) => [v.id, v]))

    expect(avisos).toEqual([])
    expect(por_id.get('kokoro/pf_dora')).toMatchObject({
      provedor: 'kokoro',
      voice_id: 'pf_dora',
      idioma: 'pt-BR',
      origem: 'original',
      genero: 'feminino',
      custo_creditos_por_caractere: 0,
      modelo_padrao: 'kokoro',
    })
    // Voz de outro idioma: sem idioma e vinda da biblioteca do motor.
    expect(por_id.get('kokoro/if_sara')).toMatchObject({ idioma: null, origem: 'biblioteca' })
    // Mistura 60/40: origem mistura.
    expect(por_id.get('kokoro/pf_dora:60+if_sara:40')).toMatchObject({ origem: 'mistura', faixa_etaria: 'adulto' })
    // Vozes derivadas por idade (ajuste @tom/@vel): origem ajuste.
    expect(por_id.get('kokoro/pf_dora@tom+5')).toMatchObject({ origem: 'ajuste', faixa_etaria: 'crianca', idioma: 'pt-BR' })
    expect(por_id.get('kokoro/pm_alex@tom-2@vel0.92')).toMatchObject({ origem: 'ajuste', faixa_etaria: 'idoso' })
  })

  it('motor vazio vira aviso do provedor (sem vozes)', async () => {
    const { vozes, avisos } = await catalogo_vozes([provedor_kokoro(() => [])])

    expect(vozes).toEqual([])
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toMatch(/Kokoro/i)
  })
})
