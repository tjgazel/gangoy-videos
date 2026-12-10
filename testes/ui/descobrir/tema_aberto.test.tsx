// Tarefa 6.4 (radar-nichos "Tema aberto no Radar"): palavras-chave, termos por idioma, cota, busca e progresso.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DetalheTema, RespostaCusto, ResumoTema, Tema } from '@compartilhado/contratos/radar'
import { useFilaStore, type JobFila } from '@/stores/fila'

const api = vi.hoisted(() => ({
  listar_temas_radar: vi.fn(),
  obter_tema_radar: vi.fn(),
  obter_custo_radar: vi.fn(),
  editar_tema_radar: vi.fn(),
  gerar_termos_radar: vi.fn(),
  buscar_radar: vi.fn(),
  listar_provedores: vi.fn(),
  listar_canais: vi.fn(),
  listar_jobs: vi.fn(async () => []),
}))
vi.mock('@/api', () => {
  class ErroApi extends Error {
    status?: number
    sugestao?: string
  }
  return { ...api, ErroApi }
})

import Radar from '@/telas/descobrir/radar'

const tema: ResumoTema = {
  id: 't1', nome: 'Mistérios', idiomas: ['pt', 'en'], palavras_chave: ['história', 'enigma'], exclusoes: ['jogo'],
  termos: { pt: ['mistérios antigos', 'enigmas'], en: ['ancient mysteries'] }, canal_id: null, criado_em: 0, atualizado_em: 0, ultima_busca: null,
}
const cota = (saldo: number, esgotada = false): RespostaCusto['cota'] => ({
  buscas: { usado: 100 - saldo, limite: 100, saldo }, unidades: { usado: 0, limite: 10000, saldo: 10000 }, esgotada, zera_em: '2026-12-11T08:00:00.000Z',
})
const custo = (buscas: number, saldo = 100): RespostaCusto => ({ custo: { buscas, unidades: 41 }, cota: cota(saldo) })

function provedores(api_key: boolean) {
  return [{ id: 'youtube', nome: 'YouTube', secao: 'publicacao', testavel: true, campos: [], credenciais: { api_key, oauth: false } }]
}

function montar() {
  const router = createMemoryRouter([{ path: '/descobrir/radar', element: <Radar /> }], { initialEntries: ['/descobrir/radar'] })
  return render(<RouterProvider router={router} />)
}

async function abrir() {
  montar()
  await userEvent.click(await screen.findByRole('button', { name: 'Abrir Mistérios' }))
  return screen.findByTestId('tema-aberto')
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  api.listar_temas_radar.mockResolvedValue([tema])
  api.listar_provedores.mockResolvedValue(provedores(true))
  api.listar_canais.mockResolvedValue([])
  api.obter_tema_radar.mockResolvedValue({ tema: tema as Tema, buscas: [], ranking: {} } satisfies DetalheTema)
  api.obter_custo_radar.mockResolvedValue(custo(3))
  api.editar_tema_radar.mockResolvedValue(tema)
  api.gerar_termos_radar.mockResolvedValue({ job: { id: 'j', referencia: 'radar:t1' } })
  api.buscar_radar.mockResolvedValue({})
  api.listar_jobs.mockResolvedValue([])
  useFilaStore.setState({ jobs: [] })
})

describe('tema aberto', () => {
  it('mostra palavras-chave, exclusões, termos por idioma e o custo com o saldo', async () => {
    const aberto = await abrir()
    expect(within(aberto).getByText('história')).toBeInTheDocument()
    expect(within(aberto).getByText('enigma')).toBeInTheDocument()
    expect(within(aberto).getByText('jogo')).toBeInTheDocument()
    expect(within(aberto).getByDisplayValue('mistérios antigos')).toBeInTheDocument()
    expect(within(aberto).getByDisplayValue('ancient mysteries')).toBeInTheDocument()
    const painel = await within(aberto).findByTestId('painel-cota')
    expect(within(painel).getByText(/3 buscas/)).toBeInTheDocument()
    expect(within(painel).getByText(/saldo de 100 buscas/)).toBeInTheDocument()
  })

  it('gera os termos pela IA', async () => {
    const aberto = await abrir()
    await userEvent.click(within(aberto).getByRole('button', { name: 'Gerar termos' }))
    expect(api.gerar_termos_radar).toHaveBeenCalledWith('t1')
  })

  it('apaga um termo, grava os restantes e atualiza o custo', async () => {
    const aberto = await abrir()
    await within(aberto).findByTestId('painel-cota')
    api.obter_custo_radar.mockResolvedValue(custo(2))
    await userEvent.click(within(aberto).getByRole('button', { name: 'Remover termo enigmas' }))
    await userEvent.click(within(aberto).getByRole('button', { name: 'Salvar termos' }))
    expect(api.editar_tema_radar).toHaveBeenCalledWith('t1', expect.objectContaining({ termos: { pt: ['mistérios antigos'], en: ['ancient mysteries'] } }))
    expect(await within(aberto).findByText(/2 buscas/)).toBeInTheDocument()
  })

  it('edita e adiciona termo antes de salvar', async () => {
    const aberto = await abrir()
    const campo = within(aberto).getByDisplayValue('enigmas')
    await userEvent.clear(campo)
    await userEvent.type(campo, 'segredos')
    await userEvent.type(within(aberto).getByLabelText('Novo termo em English'), 'lost cities{Enter}')
    await userEvent.click(within(aberto).getByRole('button', { name: 'Salvar termos' }))
    expect(api.editar_tema_radar).toHaveBeenCalledWith('t1', expect.objectContaining({ termos: { pt: ['mistérios antigos', 'segredos'], en: ['ancient mysteries', 'lost cities'] } }))
  })

  it('"Buscar" pede a busca sem fonte e "Buscar sem a API" pede o yt-dlp', async () => {
    const aberto = await abrir()
    await userEvent.click(await within(aberto).findByRole('button', { name: 'Buscar' }))
    expect(api.buscar_radar).toHaveBeenCalledWith('t1', undefined)
    expect(within(aberto).queryByRole('button', { name: 'Buscar sem a API' })).toBeNull()
  })

  it('sem saldo, bloqueia "Buscar" e oferece "Buscar sem a API"', async () => {
    api.obter_custo_radar.mockResolvedValue(custo(7, 5))
    const aberto = await abrir()
    await within(aberto).findByTestId('painel-cota')
    expect(within(aberto).getByRole('button', { name: 'Buscar' })).toBeDisabled()
    await userEvent.click(within(aberto).getByRole('button', { name: 'Buscar sem a API' }))
    expect(api.buscar_radar).toHaveBeenCalledWith('t1', 'ytdlp')
  })

  it('sem API key, só oferece a busca sem a API', async () => {
    api.listar_provedores.mockResolvedValue(provedores(false))
    const aberto = await abrir()
    await within(aberto).findByTestId('painel-cota')
    expect(within(aberto).queryByRole('button', { name: 'Buscar' })).toBeNull()
    await userEvent.click(within(aberto).getByRole('button', { name: 'Buscar sem a API' }))
    expect(api.buscar_radar).toHaveBeenCalledWith('t1', 'ytdlp')
  })

  it('mostra o progresso do job de busca e desabilita os botões', async () => {
    const aberto = await abrir()
    await within(aberto).findByTestId('painel-cota')
    const job = { id: 'j1', nome: 'descobrir_canais', referencia: 'radar:t1', status: 'executando', progresso: 40, etapa: 'Lendo canais' } as JobFila
    useFilaStore.setState({ jobs: [job] })
    const progresso = await within(aberto).findByTestId('progresso-job')
    expect(within(progresso).getByText(/Lendo canais/)).toBeInTheDocument()
    expect(within(aberto).getByRole('button', { name: 'Buscar' })).toBeDisabled()
  })

  it('mostra o erro de saldo da API de busca', async () => {
    api.buscar_radar.mockRejectedValue(Object.assign(new Error('Saldo de cota insuficiente.'), { sugestao: 'Use a busca sem a API.' }))
    const aberto = await abrir()
    await userEvent.click(await within(aberto).findByRole('button', { name: 'Buscar' }))
    expect(await screen.findByText('Saldo de cota insuficiente.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Use a busca sem a API.')).toBeInTheDocument())
  })
})
