// frontend-react · 3.1 · Stores Zustand (tema, recursos, canais) com a API simulada.
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api', () => ({
  obter_tema: vi.fn(),
  definir_tema: vi.fn(),
  obter_recursos: vi.fn(),
  listar_canais: vi.fn(),
  ler_canal: vi.fn(),
  criar_canal: vi.fn(),
  editar_canal: vi.fn(),
  enviar_logo: vi.fn(),
  vincular_referencias: vi.fn(),
  excluir_canal: vi.fn(),
}))

import * as api from '@/api'
import type { CanalDetalhado } from '@/api'
import { estado_inicial_tema, useTemaStore } from '@/stores/tema'
import { estado_inicial_recursos, useRecursosStore } from '@/stores/recursos'
import { estado_inicial_canais, useCanaisStore } from '@/stores/canais'

const m = vi.mocked(api, true)

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  nome: 'Canal Um',
  publico: '',
  feito_para_criancas: false,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
  ...extra,
})

beforeEach(() => {
  vi.resetAllMocks()
  useTemaStore.setState(estado_inicial_tema)
  useRecursosStore.setState(estado_inicial_recursos)
  useCanaisStore.setState(estado_inicial_canais)
  document.documentElement.classList.remove('claro')
})

describe('store tema', () => {
  it('carregar aplica o tema salvo (claro) no <html> e marca carregado', async () => {
    m.obter_tema.mockResolvedValue('claro')
    await useTemaStore.getState().carregar()
    expect(useTemaStore.getState().atual).toBe('claro')
    expect(useTemaStore.getState().carregado).toBe(true)
    expect(document.documentElement.classList.contains('claro')).toBe(true)
  })

  it('carregar não consulta a API de novo depois de carregado', async () => {
    m.obter_tema.mockResolvedValue('escuro')
    await useTemaStore.getState().carregar()
    await useTemaStore.getState().carregar()
    expect(m.obter_tema).toHaveBeenCalledTimes(1)
  })

  it('alternar persiste na API e troca a classe claro', async () => {
    m.definir_tema.mockResolvedValue(undefined as never)
    await useTemaStore.getState().alternar()
    expect(m.definir_tema).toHaveBeenCalledWith('claro')
    expect(useTemaStore.getState().atual).toBe('claro')
    expect(document.documentElement.classList.contains('claro')).toBe(true)
    await useTemaStore.getState().alternar()
    expect(m.definir_tema).toHaveBeenLastCalledWith('escuro')
    expect(document.documentElement.classList.contains('claro')).toBe(false)
  })

  it('alternar com falha na API mantém o tema e relança', async () => {
    m.definir_tema.mockRejectedValue(new Error('rede'))
    await expect(useTemaStore.getState().alternar()).rejects.toThrow('rede')
    expect(useTemaStore.getState().atual).toBe('escuro')
  })
})

describe('store recursos', () => {
  const perfil = { gpus: [{ nome: 'RTX', vram_total_mb: 8000, vram_livre_mb: 4000 }] } as never

  it('carregar preenche o perfil e deriva gpus/tem_gpu', async () => {
    m.obter_recursos.mockResolvedValue(perfil)
    await useRecursosStore.getState().carregar()
    const s = useRecursosStore.getState()
    expect(s.perfil).toEqual(perfil)
    expect(s.falhou).toBe(false)
    expect(s.gpus()).toHaveLength(1)
    expect(s.tem_gpu()).toBe(true)
  })

  it('falha na API marca falhou sem lançar; sem perfil não há gpu', async () => {
    m.obter_recursos.mockRejectedValue(new Error('x'))
    await useRecursosStore.getState().carregar()
    const s = useRecursosStore.getState()
    expect(s.falhou).toBe(true)
    expect(s.gpus()).toEqual([])
    expect(s.tem_gpu()).toBe(false)
  })
})

describe('store canais', () => {
  const s = () => useCanaisStore.getState()

  it('carregar_lista preenche a lista e controla carregando', async () => {
    m.listar_canais.mockResolvedValue([canal({ num_series: 0 })] as never)
    const p = s().carregar_lista()
    expect(s().carregando).toBe(true)
    await p
    expect(s().carregando).toBe(false)
    expect(s().lista).toEqual([canal({ num_series: 0 })])
    expect(s().erro).toBeNull()
  })

  it('erro da API vai para erro', async () => {
    m.listar_canais.mockRejectedValue(new Error('Falhou.'))
    await s().carregar_lista()
    expect(s().erro).toBe('Falhou.')
    expect(s().carregando).toBe(false)
  })

  it('abrir carrega o canal em atual', async () => {
    m.ler_canal.mockResolvedValue(canal({ referencias: [] }) as never)
    await s().abrir('c1')
    expect(s().atual).toEqual(canal({ referencias: [] }))
  })

  it('abrir ignora a resposta de um pedido superado (x responde depois de y)', async () => {
    let resolver_x: (c: never) => void = () => {}
    m.ler_canal.mockImplementation(((id: string) =>
      id === 'x' ? new Promise((r) => (resolver_x = r)) : Promise.resolve(canal({ id: 'y', referencias: [] }))) as never)
    const px = s().abrir('x')
    await s().abrir('y')
    resolver_x(canal({ id: 'x', referencias: [] }) as never)
    await px
    expect(s().atual?.id).toBe('y')
    expect(s().carregando).toBe(false)
  })

  it('abrir com erro limpa atual e guarda erro', async () => {
    useCanaisStore.setState({ atual: canal({ referencias: [] }) as unknown as CanalDetalhado })
    m.ler_canal.mockRejectedValue(new Error('Canal não encontrado.'))
    await s().abrir('x')
    expect(s().atual).toBeNull()
    expect(s().erro).toBe('Canal não encontrado.')
  })

  it('criar devolve o canal e põe na lista com num_series 0', async () => {
    m.criar_canal.mockResolvedValue(canal() as never)
    const novo = await s().criar({ nome: 'Canal Um' })
    expect(novo).toEqual(canal())
    expect(s().lista).toEqual([{ ...canal(), num_series: 0 }])
  })

  it('criar relança o erro e guarda em erro', async () => {
    m.criar_canal.mockRejectedValue(new Error('Nome obrigatório.'))
    await expect(s().criar({ nome: '' })).rejects.toThrow('Nome obrigatório.')
    expect(s().erro).toBe('Nome obrigatório.')
    expect(s().lista).toEqual([])
  })

  it('salvar atualiza atual e a linha da lista, preservando num_series e referencias', async () => {
    const refs = [{ id: 'r1', nome: 'R', idioma: null, estado: 'pronta' }]
    m.listar_canais.mockResolvedValue([canal({ num_series: 3 })] as never)
    m.ler_canal.mockResolvedValue(canal({ referencias: refs }) as never)
    m.editar_canal.mockResolvedValue(canal({ nome: 'Novo' }) as never)
    await s().carregar_lista()
    await s().abrir('c1')
    await s().salvar('c1', { nome: 'Novo' })
    expect(s().atual?.nome).toBe('Novo')
    expect(s().atual?.referencias).toHaveLength(1)
    expect(s().lista[0]).toEqual(canal({ nome: 'Novo', num_series: 3 }))
  })

  it('trocar_logo envia o arquivo e atualiza atual e lista', async () => {
    const com_logo = { ...marca, logo: 'canais/c1/logo.png' }
    m.listar_canais.mockResolvedValue([canal({ num_series: 1 })] as never)
    m.enviar_logo.mockResolvedValue(canal({ marca: com_logo, atualizado_em: 9, referencias: [] }) as never)
    await s().carregar_lista()
    useCanaisStore.setState({ atual: canal({ referencias: [] }) as unknown as CanalDetalhado })
    const arquivo = new Blob([new Uint8Array([1])], { type: 'image/png' })
    await s().trocar_logo('c1', arquivo)
    expect(m.enviar_logo).toHaveBeenCalledWith('c1', arquivo)
    expect(s().atual?.marca.logo).toBe('canais/c1/logo.png')
    expect(s().lista[0].marca.logo).toBe('canais/c1/logo.png')
    expect(s().lista[0].num_series).toBe(1)
  })

  it('vincular atualiza atual com as referências devolvidas', async () => {
    const refs = [{ id: 'r2', nome: 'Outra', idioma: 'en', estado: 'pronta' }]
    m.vincular_referencias.mockResolvedValue(canal({ referencias: refs }) as never)
    await s().vincular('c1', ['r2'])
    expect(m.vincular_referencias).toHaveBeenCalledWith('c1', ['r2'])
    expect(s().atual?.referencias).toEqual(refs)
  })

  it('excluir tira da lista e limpa atual se for o mesmo', async () => {
    m.listar_canais.mockResolvedValue([canal({ num_series: 0 }), canal({ id: 'c2', num_series: 0 })] as never)
    m.excluir_canal.mockResolvedValue(undefined as never)
    await s().carregar_lista()
    useCanaisStore.setState({ atual: canal({ referencias: [] }) as unknown as CanalDetalhado })
    await s().excluir('c1')
    expect(s().lista.map((c) => c.id)).toEqual(['c2'])
    expect(s().atual).toBeNull()
  })

  it('excluir com erro relança e guarda em erro', async () => {
    m.excluir_canal.mockRejectedValue(new Error('Não deu.'))
    await expect(s().excluir('c1')).rejects.toThrow('Não deu.')
    expect(s().erro).toBe('Não deu.')
  })
})
