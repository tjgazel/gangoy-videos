// frontend-react · 6.11 · Comuns da consolidação: campo de seleção, avatar do canal, abas, seção recolhível,
// estado vazio, progresso indeterminado, campo de cor e diálogo de confirmação com testid e ocupado.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Clapperboard } from 'lucide-react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AbasNavegacao } from '@/componentes/comum/abas_navegacao'
import { AvatarCanal, iniciais } from '@/componentes/comum/avatar_canal'
import { CampoCor } from '@/componentes/comum/campo_cor'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { EstadoVazio } from '@/componentes/comum/estado_vazio'
import { ProgressoIndeterminado } from '@/componentes/comum/progresso_indeterminado'
import { SecaoRecolhivel } from '@/componentes/comum/secao_recolhivel'

describe('CampoSelecao', () => {
  const opcoes = [{ valor: 'a', titulo: 'Alfa' }, { valor: 'b', titulo: 'Beta' }]
  it('mostra rótulo, valor, dica e testids', () => {
    render(
      <CampoSelecao id="x" rotulo="Letra" valor="b" opcoes={opcoes} dica="Escolha uma" on_change={vi.fn()}
        data-testid="gatilho" testid_campo="campo" />,
    )
    expect(screen.getByLabelText('Letra')).toHaveTextContent('Beta')
    expect(screen.getByTestId('gatilho')).toBeInTheDocument()
    expect(screen.getByTestId('campo')).toHaveTextContent('Escolha uma')
  })
  it('desabilita o gatilho com disabled', () => {
    render(<CampoSelecao id="x" rotulo="Letra" valor="a" opcoes={opcoes} disabled on_change={vi.fn()} />)
    expect(screen.getByLabelText('Letra')).toBeDisabled()
  })
})

describe('AvatarCanal', () => {
  it('calcula as iniciais', () => {
    expect(iniciais('Mistérios do Brasil')).toBe('MB')
    expect(iniciais('Gangoy')).toBe('GA')
    expect(iniciais('  ')).toBe('?')
  })
  it('sem logo mostra as iniciais sobre a cor do canal', () => {
    render(<AvatarCanal nome="Canal Teste" cor="#ff0000" />)
    const el = screen.getByText('CT')
    expect(el).toHaveClass('bg-(--cor-canal)')
    expect(el.style.getPropertyValue('--cor-canal')).toBe('#ff0000')
  })
})

describe('AbasNavegacao', () => {
  const abas = [
    { chave: 'um', to: '/c/1/um', rotulo: 'Um', testid: 'aba-um' },
    { chave: 'dois', to: '/c/1/dois', rotulo: 'Dois', testid: 'aba-dois' },
  ]
  function montar(ui: React.ReactElement, caminho: string) {
    const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [caminho] })
    return render(<RouterProvider router={router} />)
  }
  it('marca a aba da URL com aria-current', () => {
    montar(<AbasNavegacao rotulo="Etapas" abas={abas} />, '/c/1/dois')
    expect(screen.getByTestId('aba-dois')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('aba-um')).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('navigation', { name: 'Etapas' })).toHaveClass('overflow-x-auto', 'overflow-y-hidden')
  })
  it('como_abas usa a semântica de abas e a chave ativa', () => {
    montar(<AbasNavegacao rotulo="Seções" abas={abas} como_abas ativa="um" />, '/c/1')
    expect(screen.getByRole('tablist', { name: 'Seções' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Um')
  })
})

describe('SecaoRecolhivel', () => {
  it('abre e fecha pelo título', async () => {
    render(<SecaoRecolhivel titulo="Avançado" testid="sec">conteúdo</SecaoRecolhivel>)
    expect(screen.queryByText('conteúdo')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Avançado' }))
    expect(screen.getByText('conteúdo')).toBeInTheDocument()
  })
  it('forcar_montagem mantém o conteúdo no DOM, escondido', () => {
    render(<SecaoRecolhivel titulo="Memória" forcar_montagem>texto fixo</SecaoRecolhivel>)
    expect(screen.getByText('texto fixo', { selector: '*' })).toBeInTheDocument()
  })
})

describe('EstadoVazio', () => {
  it('mostra ícone, título, texto e ação', () => {
    render(
      <EstadoVazio icone={Clapperboard} titulo="Nada aqui" texto="Crie a primeira" testid="vazio" role="alert">
        <button type="button">Criar</button>
      </EstadoVazio>,
    )
    const caixa = screen.getByTestId('vazio')
    expect(caixa).toHaveClass('border-dashed')
    expect(caixa).toHaveTextContent('Nada aquiCrie a primeira')
    expect(screen.getByRole('alert')).toBe(caixa)
    expect(screen.getByRole('button', { name: 'Criar' })).toBeInTheDocument()
  })
})

describe('ProgressoIndeterminado', () => {
  it('sem valor pulsa; com valor mostra o avanço no token progresso', () => {
    const { rerender } = render(<ProgressoIndeterminado aria-label="p" />)
    expect(screen.getByRole('progressbar')).toHaveClass('animate-pulse', 'bg-progresso/20')
    rerender(<ProgressoIndeterminado aria-label="p" valor={40} />)
    expect(screen.getByRole('progressbar')).not.toHaveClass('animate-pulse')
  })
})

describe('CampoCor', () => {
  it('só aplica o hex quando forma um #RRGGBB válido', async () => {
    const mudar = vi.fn()
    render(<CampoCor id="cor" rotulo="Cor principal" cor="#112233" on_mudar={mudar} />)
    const hex = screen.getByLabelText('Cor principal em hex')
    await userEvent.clear(hex)
    await userEvent.type(hex, '#abc')
    expect(mudar).not.toHaveBeenCalled()
    await userEvent.type(hex, 'def')
    expect(mudar).toHaveBeenLastCalledWith('#ABCDEF')
  })
})

describe('DialogoConfirmar · testid e ocupado', () => {
  it('põe o testid no diálogo e desabilita os botões enquanto ocupado', () => {
    render(
      <DialogoConfirmar aberto titulo="Apagar?" texto_confirmar="Apagar" testid="dlg" ocupado
        on_confirmar={vi.fn()} on_cancelar={vi.fn()} />,
    )
    expect(screen.getByTestId('dlg')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apagar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  })
})
