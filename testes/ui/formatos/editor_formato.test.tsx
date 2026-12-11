// formatos · 5.2 · Editor de formato: seções, selo de origem por campo e edição que marca `voce`.
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { DadosFormato, OrigemCampos } from '@compartilhado/contratos/formato'
import { EditorFormato } from '@/componentes/formatos/editor_formato'

const dados: DadosFormato = {
  forma: { gancho: 'Fato chocante', promessa_s: 25, fechamento: 'Pergunta final', ppm: 155, duracao_min: 8 },
  corpo: { tipo: 'cronologia', orientacao: 'Siga a ordem dos fatos.' },
  falas: 'so_narrador',
  tom: 'Sério e claro',
  licoes: ['Abra forte'],
  estilo_cena: { proporcao_grafico: 0.2, proporcao_video_ia: 0.1, graficos: ['cartela'], clima_musica: 'Tensa', efeitos: 'poucos' },
}
const origem: OrigemCampos = {
  'forma.ppm': 'medido', 'forma.duracao_min': 'medido', 'forma.promessa_s': 'medido',
  'forma.gancho': 'ia', 'tom': 'ia', 'falas': 'pronto',
}

// Mantém o estado como a tela faz: o editor só avisa as mudanças.
function Hospedeiro({ aoMudar = vi.fn(), somente_leitura = false }: { aoMudar?: (d: DadosFormato, o: OrigemCampos) => void; somente_leitura?: boolean }) {
  const [estado, set_estado] = useState({ dados, origem })
  return (
    <EditorFormato
      dados={estado.dados}
      origem_campos={estado.origem}
      somente_leitura={somente_leitura}
      ao_mudar={(d, o) => { set_estado({ dados: d, origem: o }); aoMudar(d, o) }}
    />
  )
}

describe('EditorFormato', () => {
  it('mostra as cinco seções e o selo de estilo de cena', () => {
    render(<Hospedeiro />)
    for (const titulo of ['Forma', 'Corpo', 'Falas', 'Tom e lições', 'Estilo de cena']) {
      expect(screen.getByRole('heading', { name: titulo })).toBeInTheDocument()
    }
    const estilo = screen.getByTestId('secao-estilo_cena')
    expect(within(estilo).getByText('usado a partir da tipos-de-cena')).toBeInTheDocument()
  })

  it('mostra o selo de origem de cada campo', () => {
    render(<Hospedeiro />)
    expect(screen.getByTestId('origem-forma.ppm')).toHaveTextContent('medido')
    expect(screen.getByTestId('origem-forma.gancho')).toHaveTextContent('IA')
    expect(screen.getByTestId('origem-falas')).toHaveTextContent('pronto')
  })

  it('editar o ppm devolve o dado novo e marca o campo como você, sem mexer nos outros', () => {
    const aoMudar = vi.fn()
    render(<Hospedeiro aoMudar={aoMudar} />)
    fireEvent.change(screen.getByLabelText('Palavras por minuto'), { target: { value: '170' } })
    const [d, o] = aoMudar.mock.calls[0] as [DadosFormato, OrigemCampos]
    expect(d.forma.ppm).toBe(170)
    expect(o['forma.ppm']).toBe('voce')
    expect(o['forma.duracao_min']).toBe('medido')
    expect(screen.getByTestId('origem-forma.ppm')).toHaveTextContent('você')
  })

  it('edita texto, select e lista de lições', async () => {
    const usuario = userEvent.setup()
    const aoMudar = vi.fn()
    render(<Hospedeiro aoMudar={aoMudar} />)
    fireEvent.change(screen.getByLabelText('Tom'), { target: { value: 'Leve' } })
    expect(screen.getByTestId('origem-tom')).toHaveTextContent('você')
    await usuario.selectOptions(screen.getByLabelText('Tipo de corpo'), 'lista')
    expect(screen.getByTestId('origem-corpo.tipo')).toHaveTextContent('você')
    await usuario.click(screen.getByRole('button', { name: 'Adicionar lição' }))
    const ultimo = aoMudar.mock.calls.at(-1) as [DadosFormato, OrigemCampos]
    expect(ultimo[0].licoes).toEqual(['Abra forte', ''])
    expect(ultimo[1].licoes).toBe('voce')
  })

  it('marca os gráficos de cena com checkboxes', async () => {
    const usuario = userEvent.setup()
    const aoMudar = vi.fn()
    render(<Hospedeiro aoMudar={aoMudar} />)
    await usuario.click(screen.getByRole('checkbox', { name: 'numero' }))
    const [d, o] = aoMudar.mock.calls[0] as [DadosFormato, OrigemCampos]
    expect(d.estilo_cena.graficos).toEqual(['cartela', 'numero'])
    expect(o['estilo_cena.graficos']).toBe('voce')
  })

  it('somente leitura desabilita todos os campos', () => {
    render(<Hospedeiro somente_leitura />)
    for (const campo of screen.getAllByRole('textbox')) expect(campo).toBeDisabled()
    for (const campo of screen.getAllByRole('spinbutton')) expect(campo).toBeDisabled()
    for (const campo of screen.getAllByRole('combobox')) expect(campo).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Adicionar lição' })).not.toBeInTheDocument()
  })
})
