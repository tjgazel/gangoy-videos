// Tarefa 6.6 (radar-nichos "Painel do nicho", "Parecer da IA local", "Evolução entre buscas",
// "Comparação de temas" e "Tela Radar"): componentes do nicho isolados, com o hook simulado.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Busca, ItemComparacao, Parecer, PainelIdioma, ResumoTema } from '@compartilhado/contratos/radar'
import { CompararTemas } from '@/componentes/radar/comparar_temas'
import { HistoricoBuscas } from '@/componentes/radar/historico_buscas'
import { ListaTemas } from '@/componentes/radar/lista_temas'
import { PainelNicho } from '@/componentes/radar/painel_nicho'
import { ParecerIa } from '@/componentes/radar/parecer_ia'
import type { use_radar } from '@/componentes/radar/use_radar'

type Radar = ReturnType<typeof use_radar>

const parecer: Parecer = {
  oportunidade: 'alta', saturacao: 'media', riscos: ['Direitos de imagem'], angulos: ['Casos sem solução', 'Linha do tempo', 'Mapas animados'],
  resumo: 'Nicho aquecido com poucos canais grandes.',
}

function painel_pt(extra: Partial<PainelIdioma> = {}): PainelIdioma {
  return { canais: 12, novos: 3, pequenos_em_alta: 2, mediana_views: 15000, concentracao: 0.4, fatia_dark: 0.5, ...extra }
}

function busca(id: string, extra: Partial<Busca> = {}): Busca {
  return {
    id, tema_id: 't1', termos: {}, fonte: 'api', estado: 'concluida', erro: null, custo_estimado: null,
    custo_real: { buscas: 4, unidades: 120 }, painel: { pt: painel_pt() }, parecer, criada_em: 0, concluida_em: new Date(2026, 11, 3, 12).getTime(), ...extra,
  }
}

const VARIACAO_NULA = { canais: null, novos: null, pequenos_em_alta: null, mediana_views: null, concentracao: null, fatia_dark: null }

function radar_com(extra: Partial<Radar>): Radar {
  return { temas: [], detalhe: null, gerando_parecer: false, comparacao: null, gerar_parecer: vi.fn(), comparar: vi.fn(), fechar_comparacao: vi.fn(), ...extra } as unknown as Radar
}

function com_buscas(...buscas: { busca: Busca; variacao: object }[]): Radar {
  return radar_com({ detalhe: { tema: {}, buscas, ranking: {} } as unknown as Radar['detalhe'] })
}

describe('painel do nicho', () => {
  it('mostra os números por idioma com a variação desde a busca anterior', () => {
    const variacao = { pt: { ...VARIACAO_NULA, canais: 3, concentracao: -0.05 } }
    render(<PainelNicho radar={com_buscas({ busca: busca('b2'), variacao }, { busca: busca('b1', { painel: { pt: painel_pt({ canais: 9 }) } }), variacao: {} })} />)
    const pt = screen.getByRole('region', { name: 'Painel Português' })
    expect(within(pt).getByText('Canais encontrados').nextSibling).toHaveTextContent('12')
    expect(within(pt).getByText('Mediana de views (30 dias)').nextSibling).toHaveTextContent('15.000')
    expect(within(pt).getByText('Concentração nos 3 maiores').nextSibling).toHaveTextContent('40%')
    expect(within(pt).getByTestId('variacao-pt-canais')).toHaveTextContent('+3')
    expect(within(pt).getByTestId('variacao-pt-concentracao')).toHaveTextContent('-5 p.p.')
    expect(within(pt).queryByTestId('variacao-pt-novos')).toBeNull()
    expect(screen.queryByText(/Primeira busca/)).toBeNull()
  })

  it('na primeira busca não mostra variação, nem zerada', () => {
    render(<PainelNicho radar={com_buscas({ busca: busca('b1'), variacao: { pt: VARIACAO_NULA } })} />)
    expect(screen.getByRole('region', { name: 'Painel Português' })).toBeInTheDocument()
    expect(screen.queryByTestId('variacao-pt-canais')).toBeNull()
    expect(screen.getByText(/Primeira busca/)).toBeInTheDocument()
  })

  it('sem busca concluída, fica vazio', () => {
    render(<PainelNicho radar={com_buscas()} />)
    expect(screen.getByText('Sem painel ainda: faça a primeira busca.')).toBeInTheDocument()
  })
})

describe('parecer da IA', () => {
  it('mostra o parecer num bloco próprio com o selo "opinião da IA", fora do painel', () => {
    render(<ParecerIa radar={com_buscas({ busca: busca('b1'), variacao: {} })} />)
    const bloco = screen.getByTestId('parecer')
    expect(within(bloco).getByText('opinião da IA')).toBeInTheDocument()
    expect(within(bloco).getByText('Oportunidade alta')).toBeInTheDocument()
    expect(within(bloco).getByText('Saturação média')).toBeInTheDocument()
    expect(within(bloco).getByText('Direitos de imagem')).toBeInTheDocument()
    expect(within(bloco).getAllByRole('listitem')).toHaveLength(4)
    expect(within(bloco).getByText('Nicho aquecido com poucos canais grandes.')).toBeInTheDocument()
  })

  it('"Refazer parecer" pede um novo parecer e fica desativado enquanto gera', async () => {
    const radar = com_buscas({ busca: busca('b1'), variacao: {} })
    const { rerender } = render(<ParecerIa radar={radar} />)
    await userEvent.click(screen.getByRole('button', { name: 'Refazer parecer' }))
    expect(radar.gerar_parecer).toHaveBeenCalledTimes(1)
    rerender(<ParecerIa radar={{ ...radar, gerando_parecer: true }} />)
    expect(screen.getByRole('button', { name: 'Gerando parecer…' })).toBeDisabled()
  })

  it('busca sem parecer avisa e continua oferecendo refazer', () => {
    render(<ParecerIa radar={com_buscas({ busca: busca('b1', { parecer: null }), variacao: {} })} />)
    expect(screen.getByText('Esta busca ainda não tem parecer.')).toBeInTheDocument()
    expect(screen.queryByTestId('parecer')).toBeNull()
    expect(screen.getByRole('button', { name: 'Refazer parecer' })).toBeInTheDocument()
  })

  it('sem busca, não oferece refazer', () => {
    render(<ParecerIa radar={com_buscas()} />)
    expect(screen.getByText('Sem parecer: faça a primeira busca.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Refazer parecer' })).toBeNull()
  })
})

describe('histórico das buscas', () => {
  it('lista data, fonte, custo e oportunidade de cada busca', () => {
    const radar = com_buscas(
      { busca: busca('b2'), variacao: {} },
      { busca: busca('b1', { fonte: 'ytdlp', custo_real: { buscas: 0, unidades: 0 }, parecer: null, concluida_em: new Date(2026, 10, 20, 12).getTime() }), variacao: {} },
    )
    render(<HistoricoBuscas radar={radar} />)
    const recente = screen.getByTestId('busca-b2')
    expect(recente).toHaveTextContent('03/12/2026')
    expect(recente).toHaveTextContent('API')
    expect(recente).toHaveTextContent('4 buscas · 120 unidades')
    expect(recente).toHaveTextContent('Oportunidade alta')
    const antiga = screen.getByTestId('busca-b1')
    expect(antiga).toHaveTextContent('20/11/2026')
    expect(antiga).toHaveTextContent('yt-dlp')
    expect(antiga).not.toHaveTextContent('Oportunidade')
  })

  it('sem buscas, avisa que não há nenhuma', () => {
    render(<HistoricoBuscas radar={com_buscas()} />)
    expect(screen.getByText('Nenhuma busca concluída ainda.')).toBeInTheDocument()
  })
})

function resumo(id: string, nome: string): ResumoTema {
  return { id, nome, idiomas: ['pt'], palavras_chave: ['x'], exclusoes: [], termos: {}, canal_id: null, criado_em: 0, atualizado_em: 0, ultima_busca: null }
}

const temas = ['a', 'b', 'c', 'd', 'e'].map((id) => resumo(id, `Tema ${id}`))

function montar_lista(radar: Radar) {
  render(<ListaTemas temas={temas} canais={[]} aberto_id={null} on_abrir={vi.fn()} on_editar={vi.fn()} on_apagar={vi.fn()} radar={radar} />)
}

describe('comparar temas', () => {
  it('só habilita "Comparar" com 2 a 4 temas marcados e envia os ids', async () => {
    const radar = radar_com({ temas })
    montar_lista(radar)
    const comparar = screen.getByRole('button', { name: 'Comparar' })
    expect(comparar).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Comparar Tema a' }))
    expect(comparar).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Comparar Tema c' }))
    expect(comparar).toBeEnabled()
    await userEvent.click(comparar)
    expect(radar.comparar).toHaveBeenCalledWith(['a', 'c'])
  })

  it('não deixa marcar um quinto tema', async () => {
    montar_lista(radar_com({ temas }))
    for (const id of ['a', 'b', 'c', 'd']) await userEvent.click(screen.getByRole('checkbox', { name: `Comparar Tema ${id}` }))
    expect(screen.getByRole('checkbox', { name: 'Comparar Tema e' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Comparar' })).toBeEnabled()
  })

  it('mostra painel e parecer lado a lado, com "sem busca" para o tema sem busca', async () => {
    const comparacao: ItemComparacao[] = [
      { tema_id: 'a', sem_busca: false, busca_id: 'b1', painel: { pt: painel_pt() }, parecer },
      { tema_id: 'b', sem_busca: true },
    ]
    const radar = radar_com({ temas, comparacao })
    render(<CompararTemas radar={radar} />)
    const a = screen.getByTestId('comparacao-a')
    expect(within(a).getByText('Tema a')).toBeInTheDocument()
    expect(within(a).getByRole('region', { name: 'Painel Português' })).toBeInTheDocument()
    expect(within(a).getByText('opinião da IA')).toBeInTheDocument()
    expect(within(screen.getByTestId('comparacao-b')).getByText('sem busca')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Fechar comparação' }))
    expect(radar.fechar_comparacao).toHaveBeenCalled()
  })

  it('não mostra nada sem comparação', () => {
    const { container } = render(<CompararTemas radar={radar_com({})} />)
    expect(container).toBeEmptyDOMElement()
  })
})
