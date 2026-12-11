// vozes-das-referencias · 5.1 a 5.3 · Hook use_voz_narrador, botão "Criar voz pelas referências", diálogo e
// lista "Vozes do canal" (spec voz-narrador-referencias).
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  obter_narradores_referencias: vi.fn(),
  pedir_voz_narrador: vi.fn(),
  copiar_voz_narrador: vi.fn(),
  obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
  listar_modelos_ollama: vi.fn(async () => []),
}))
vi.mock('@/api', async (original) => ({ ...(await original<object>()), ...api }))
vi.mock('@/componentes/voz/previa_voz', () => ({ tocar_previa: vi.fn(), limpar_cache_previas: vi.fn() }))

import type { RespostaNarradoresReferencias } from '@compartilhado/contratos/narrador'
import { use_voz_narrador } from '@/componentes/voz/use_voz_narrador'
import { VozConfig, type VozConfigProps } from '@/componentes/voz/voz_config'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

const perfil = (extra: object = {}) => ({
  genero: 'feminino', faixa_etaria: 'adulto', altura_hz: 200, variacao_st: 3, ppm_fala: 150, tom: 'calmo e firme',
  sotaque: 'americano', videos: 3, ...extra,
})
function dados(extra: Partial<RespostaNarradoresReferencias> = {}): RespostaNarradoresReferencias {
  return {
    idioma: 'en',
    perfis: [{ referencia_id: 'r1', referencia_nome: 'Canal Alfa', idioma: 'en', perfil: perfil() as never }],
    vozes_do_canal: [], tem_audio_narrado: false, ...extra,
  }
}
const job = (status: JobFila['status'], extra: Partial<JobFila> = {}): JobFila => ({
  id: 'j1', nome: 'criar_voz_narrador', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
  referencia: 'voz_narrador:p1', projeto_id: 'p1', ...extra,
})
const vozes = [{ id: 'voxcpm/padrao-narrador_f', nome: 'Narradora' }]
const recarregar = vi.fn(async () => {})

function props(extra: Partial<VozConfigProps> = {}): VozConfigProps {
  return {
    modo: 'narrado', voz_narrador: 'voxcpm/padrao-narrador_f', personagens: [], vozes, projeto_id: 'p1', idioma: 'en',
    salvar_modo: vi.fn(async () => {}), salvar_voz_narrador: vi.fn(async () => {}), salvar_voz_personagem: vi.fn(async () => {}),
    on_vozes_alteradas: vi.fn(), ...extra,
  }
}
async function montar(extra: Partial<VozConfigProps> = {}) {
  const p = props(extra)
  const r = render(<VozConfig {...p} />)
  await waitFor(() => expect(api.obter_vozes_padrao).toHaveBeenCalled())
  return { ...r, p }
}

beforeEach(() => {
  vi.clearAllMocks()
  reiniciar_projeto_atual()
  useFilaStore.setState({ jobs: [] })
  useProjetoAtualStore.setState({ projeto: { id: 'p1' } as never, recarregar } as never)
  api.obter_narradores_referencias.mockReset().mockResolvedValue(dados())
  api.pedir_voz_narrador.mockReset().mockResolvedValue({ job: job('pendente') })
  api.copiar_voz_narrador.mockReset().mockResolvedValue({ voz: { id: 'v2', voz_id: 'voxcpm/v2' } })
})

describe('use_voz_narrador', () => {
  it('carrega os perfis e, ao terminar o job, recarrega projeto, vozes e perfis', async () => {
    const on_vozes_alteradas = vi.fn()
    const { result } = renderHook(() => use_voz_narrador({ projeto_id: 'p1', on_vozes_alteradas }))
    await waitFor(() => expect(result.current.dados?.perfis).toHaveLength(1))
    expect(api.obter_narradores_referencias).toHaveBeenCalledWith('p1')

    await act(async () => { await result.current.gerar({ referencia_id: 'r1' }) })
    expect(api.pedir_voz_narrador).toHaveBeenCalledWith('p1', { referencia_id: 'r1' })
    expect(result.current.gerando).toBe(true)

    act(() => { useFilaStore.getState().aplicar(job('executando')) })
    expect(result.current.gerando).toBe(true)
    act(() => { useFilaStore.getState().aplicar(job('concluido')) })
    await waitFor(() => expect(result.current.gerando).toBe(false))
    expect(recarregar).toHaveBeenCalled()
    expect(on_vozes_alteradas).toHaveBeenCalled()
    expect(api.obter_narradores_referencias).toHaveBeenCalledTimes(2)
  })

  it('job com erro mostra a mensagem e a sugestão', async () => {
    const { result } = renderHook(() => use_voz_narrador({ projeto_id: 'p1' }))
    await waitFor(() => expect(result.current.dados).not.toBeNull())
    act(() => { useFilaStore.getState().aplicar(job('executando')) })
    act(() => { useFilaStore.getState().aplicar(job('erro', { mensagem: 'Não ficou parecida.', sugestao: 'Tente de novo.' })) })
    await waitFor(() => expect(result.current.erro).toBe('Não ficou parecida. Tente de novo.'))
    expect(result.current.gerando).toBe(false)
  })

  it('sem projeto_id não chama a API', () => {
    renderHook(() => use_voz_narrador({ projeto_id: null }))
    expect(api.obter_narradores_referencias).not.toHaveBeenCalled()
  })
})

describe('botão "Criar voz pelas referências"', () => {
  it('não aparece sem perfil nem voz do canal e aparece com um perfil', async () => {
    api.obter_narradores_referencias.mockResolvedValue(dados({ perfis: [] }))
    const a = await montar()
    await waitFor(() => expect(api.obter_narradores_referencias).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Criar voz pelas referências' })).toBeNull()
    a.unmount()

    api.obter_narradores_referencias.mockResolvedValue(dados())
    await montar()
    expect(await screen.findByRole('button', { name: 'Criar voz pelas referências' })).toBeInTheDocument()
  })
})

describe('diálogo da voz do narrador', () => {
  async function abrir(extra: Partial<RespostaNarradoresReferencias> = {}) {
    api.obter_narradores_referencias.mockResolvedValue(dados(extra))
    const user = userEvent.setup()
    const r = await montar()
    await user.click(await screen.findByRole('button', { name: 'Criar voz pelas referências' }))
    await screen.findByTestId('dialogo-voz-narrador')
    return { user, ...r }
  }

  it('mostra o perfil, troca o sotaque, gera com a referência e mostra "Gerando voz…"', async () => {
    const { user } = await abrir()
    const dlg = screen.getByTestId('dialogo-voz-narrador')
    expect(within(dlg).getByText('calmo e firme')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: /Sotaque/ }))
    await user.click(await screen.findByRole('option', { name: 'Britânico' }))
    await user.click(screen.getByRole('button', { name: 'Gerar' }))
    await waitFor(() => expect(api.pedir_voz_narrador).toHaveBeenCalledWith('p1', {
      referencia_id: 'r1', genero: 'feminino', faixa_etaria: 'adulto', sotaque: 'britanico',
    }))
    expect(await screen.findByRole('button', { name: 'Gerando voz…' })).toBeDisabled()
  })

  it('sem gênero no perfil, "Gerar" fica desabilitado com o aviso', async () => {
    await abrir({ perfis: [{ referencia_id: 'r1', referencia_nome: 'Canal Alfa', idioma: 'en', perfil: perfil({ genero: null }) as never }] })
    expect(screen.getByRole('button', { name: 'Gerar' })).toBeDisabled()
    expect(screen.getByText('Escolha o gênero da voz: a altura medida não bastou para definir.')).toBeInTheDocument()
  })

  it('avisa quando já há áudio narrado', async () => {
    await abrir({ tem_audio_narrado: true })
    expect(screen.getByText('Esta série já tem áudio narrado. Trocar a voz do narrador deixa essas cenas desatualizadas.')).toBeInTheDocument()
  })

  it('lista "Vozes do canal" e "Usar nesta série" copia a voz e atualiza projeto e vozes', async () => {
    const voz = { id: 'v1', voz_id: 'voxcpm/v1', nome: 'Voz da Série A', descricao: 'x', semente: 7, genero: 'feminino', faixa_etaria: 'adulto', serie_id: 'pa', serie_titulo: 'Série A' }
    const { user, p } = await abrir({ perfis: [], vozes_do_canal: [voz as never] })
    expect(screen.getByText('Vozes do canal')).toBeInTheDocument()
    expect(screen.getByText(/Voz da Série A/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Usar nesta série' }))
    await waitFor(() => expect(api.copiar_voz_narrador).toHaveBeenCalledWith('p1', { voz_id: 'voxcpm/v1' }))
    await waitFor(() => expect(p.on_vozes_alteradas).toHaveBeenCalled())
    expect(recarregar).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByTestId('dialogo-voz-narrador')).not.toBeInTheDocument())
  })
})
