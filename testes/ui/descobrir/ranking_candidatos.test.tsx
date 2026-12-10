// Tarefa 6.5 (radar-nichos "Candidato no ranking"): listas por idioma, filtros, cartão do candidato e ações.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { CandidatoDetalhado, DetalheTema, Tema } from '@compartilhado/contratos/radar'

vi.mock('@/api', () => ({ url_thumbnail_radar: (c: string) => `http://api${c}?t=x` }))

import { RankingCandidatos } from '@/componentes/radar/ranking_candidatos'
import type { use_radar } from '@/componentes/radar/use_radar'

function candidato(id: string, extra: Partial<CandidatoDetalhado> = {}): CandidatoDetalhado {
  return {
    id, tema_id: 't1', canal_yt_id: `UC${id}`, nome: `Canal ${id}`, url: `https://www.youtube.com/channel/UC${id}`, idioma: 'pt', pais: null,
    inscritos: 12_500, views_total: 1, num_videos: 5, criado_no_youtube: new Date(Date.now() - 200 * 86_400_000).toISOString(), amostra: [],
    nota: 72, componentes: null, anterior: null, parcial: false, triagem: null, estado: 'novo', referencia_id: null, busca_id: null,
    criado_em: 0, atualizado_em: 0, variacao: { nota: null, inscritos: null }, thumbnails: [], ...extra,
  }
}

function montar(ranking: DetalheTema['ranking'], extra: Partial<ReturnType<typeof use_radar>> = {}) {
  const radar = {
    detalhe: { tema: { id: 't1', nome: 'Tema', idiomas: ['pt', 'en'] } as Tema, buscas: [], ranking },
    filtros: {}, triando: [], estudos: {},
    definir_filtros: vi.fn(), definir_estado: vi.fn(), avaliar: vi.fn(), estudar: vi.fn(), ...extra,
  } as unknown as ReturnType<typeof use_radar>
  render(<MemoryRouter><RankingCandidatos radar={radar} /></MemoryRouter>)
  return radar
}

describe('RankingCandidatos', () => {
  it('mostra uma lista por idioma, na ordem recebida', () => {
    montar({ pt: [candidato('a'), candidato('b')], en: [candidato('c', { idioma: 'en' })] })
    const pt = within(screen.getByTestId('ranking-pt'))
    expect(pt.getAllByRole('listitem').map((li) => li.getAttribute('data-testid'))).toEqual(['candidato-a', 'candidato-b'])
    expect(within(screen.getByTestId('ranking-en')).getByText('Canal c')).toBeInTheDocument()
  })

  it('aplica os filtros de estado, triagem e inscritos', async () => {
    const user = userEvent.setup()
    const radar = montar({ pt: [candidato('a')] })
    await user.click(screen.getByRole('combobox', { name: 'Estado' }))
    await user.click(await screen.findByRole('option', { name: 'Salvo' }))
    expect(radar.definir_filtros).toHaveBeenLastCalledWith({ estado: 'salvo' })
    await user.click(screen.getByRole('combobox', { name: 'Triagem' }))
    await user.click(await screen.findByRole('option', { name: 'Não avaliado' }))
    expect(radar.definir_filtros).toHaveBeenLastCalledWith({ triagem: 'nao_avaliado' })
    await user.type(screen.getByLabelText('Inscritos mínimo'), '1000')
    await user.tab()
    expect(radar.definir_filtros).toHaveBeenLastCalledWith({ inscritos_min: 1000 })
  })

  it('mostra nome, inscritos, nota com variação, idade, thumbnails, selo parcial e link externo', () => {
    montar({
      pt: [candidato('a', { variacao: { nota: 5, inscritos: 1 }, parcial: true, thumbnails: ['/api/radar/temas/t1/thumbs/UCa/1.jpg'] })],
    })
    const cartao = within(screen.getByTestId('candidato-a'))
    expect(cartao.getByText(/12,5\s?mil inscritos/)).toBeInTheDocument()
    expect(cartao.getByText(/Nota 72/)).toBeInTheDocument()
    expect(cartao.getByLabelText('Variação da nota')).toHaveTextContent('+5')
    expect(cartao.getByText('6 meses de canal')).toBeInTheDocument()
    expect(cartao.getByText('dados parciais')).toBeInTheDocument()
    expect(cartao.getByRole('img')).toHaveAttribute('src', 'http://api/api/radar/temas/t1/thumbs/UCa/1.jpg?t=x')
    const link = cartao.getByRole('link', { name: /Abrir canal Canal a/ })
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/channel/UCa')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('mostra a triagem com o motivo, ou que está triando', () => {
    montar({
      pt: [
        candidato('a', { triagem: { veredito: 'sim', tem_rosto: false, estilo: 'x', motivo: 'Sem rosto e com narração.' } }),
        candidato('b'),
      ],
    }, { triando: ['UCb'] } as never)
    expect(within(screen.getByTestId('candidato-a')).getByText('Sem rosto e com narração.')).toBeInTheDocument()
    expect(within(screen.getByTestId('candidato-b')).getByText(/Triando/)).toBeInTheDocument()
  })

  it('Salvar, Descartar, Avaliar e Estudar chamam as ações do hook', async () => {
    const user = userEvent.setup()
    const radar = montar({ pt: [candidato('a')] })
    const cartao = within(screen.getByTestId('candidato-a'))
    await user.click(cartao.getByRole('button', { name: 'Salvar' }))
    expect(radar.definir_estado).toHaveBeenCalledWith('a', 'salvo')
    await user.click(cartao.getByRole('button', { name: 'Descartar' }))
    expect(radar.definir_estado).toHaveBeenCalledWith('a', 'descartado')
    await user.click(cartao.getByRole('button', { name: 'Avaliar' }))
    expect(radar.avaliar).toHaveBeenCalledWith('a')
    await user.click(cartao.getByRole('button', { name: 'Estudar' }))
    expect(radar.estudar).toHaveBeenCalledWith('a')
  })

  it('depois de estudar mostra "Em estudo" e o link para a Biblioteca', () => {
    montar({ pt: [candidato('a'), candidato('b', { estado: 'referencia', referencia_id: 'r1' })] }, { estudos: { a: { id: 'r1' } } } as never)
    for (const id of ['a', 'b']) {
      const cartao = within(screen.getByTestId(`candidato-${id}`))
      expect(cartao.getByText('Em estudo')).toBeInTheDocument()
      expect(cartao.getByRole('link', { name: 'Ver na Biblioteca' })).toHaveAttribute('href', '/descobrir/biblioteca')
      expect(cartao.queryByRole('button', { name: 'Estudar' })).toBeNull()
    }
  })
})
