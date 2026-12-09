// voz-provedores · 1.2 · Catálogo de vozes. vozes-padrao · 3.4 · Só o VoxCPM2 (spec voz-tts —
// "Catálogo de vozes do VoxCPM2"): `catalogo_vozes` qualifica o id (`voxcpm/<id nativo>`) e nunca
// lança: motor não pronto, sem vozes ou com erro vira aviso.
import { describe, expect, it } from 'vitest'
import { AVISO_SEM_PROVEDOR, catalogo_vozes, type ProvedorVoz, type VozProvedor } from '../../../backend/voz/provedores_voz'

const AVISO = 'VoxCPM2 indisponível no teste.'

function provedor(listar: () => Promise<VozProvedor[]> | VozProvedor[], extra: Partial<ProvedorVoz> = {}): ProvedorVoz {
  return { nome: 'voxcpm', aviso_indisponivel: AVISO, listar: async () => listar(), ...extra }
}

describe('catalogo_vozes', () => {
  it('qualifica o id e devolve os metadados da voz', async () => {
    const { vozes, avisos } = await catalogo_vozes([provedor(() => [
      { id: 'padrao-adulto_f1', nome: 'Mulher determinada', idioma: 'pt-BR', genero: 'feminino', faixa_etaria: 'adulto', origem: 'design', padrao: true },
      { id: 'abc', nome: 'Minha voz', idioma: 'pt-BR', genero: null, faixa_etaria: 'idoso', origem: 'clonada' },
    ])])
    expect(avisos).toEqual([])
    expect(vozes).toEqual([
      {
        id: 'voxcpm/padrao-adulto_f1', provedor: 'voxcpm', voice_id: 'padrao-adulto_f1', nome: 'Mulher determinada',
        idioma: 'pt-BR', genero: 'feminino', faixa_etaria: 'adulto', origem: 'design', padrao: true, disponivel: true,
      },
      {
        id: 'voxcpm/abc', provedor: 'voxcpm', voice_id: 'abc', nome: 'Minha voz',
        idioma: 'pt-BR', genero: null, faixa_etaria: 'idoso', origem: 'clonada', padrao: false, disponivel: true,
      },
    ])
  })

  it('id já qualificado não duplica o prefixo', async () => {
    const { vozes } = await catalogo_vozes([provedor(() => [{ id: 'voxcpm/abc', nome: 'A' }])])
    expect(vozes[0]).toMatchObject({ id: 'voxcpm/abc', voice_id: 'abc' })
  })

  it('aplica o padrão quando a voz não informa metadados', async () => {
    const { vozes } = await catalogo_vozes([provedor(() => [{ id: 'x', nome: 'Sem metadados' }])])
    expect(vozes[0]).toMatchObject({ idioma: null, genero: null, faixa_etaria: 'adulto', origem: 'design', padrao: false })
  })

  it('motor indisponível, sem vozes ou que lança vira aviso', async () => {
    expect(await catalogo_vozes([provedor(() => [{ id: 'x', nome: 'X' }], { disponivel: false })])).toEqual({ vozes: [], avisos: [AVISO] })
    expect(await catalogo_vozes([provedor(() => [])])).toEqual({ vozes: [], avisos: [AVISO] })
    expect(await catalogo_vozes([provedor(() => Promise.reject(new Error('falhou')))])).toEqual({ vozes: [], avisos: [AVISO] })
  })

  it('sem o VoxCPM2 ligado: lista vazia e aviso em pt-BR que cita os 8 GB', async () => {
    const { vozes, avisos } = await catalogo_vozes([])
    expect(vozes).toEqual([])
    expect(avisos).toEqual([AVISO_SEM_PROVEDOR])
    expect(AVISO_SEM_PROVEDOR).toMatch(/NVIDIA com 8 GB/)
  })
})
