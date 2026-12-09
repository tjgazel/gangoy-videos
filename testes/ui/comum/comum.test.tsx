// frontend-react · 2.6 · Componentes comuns e hooks (alerta, confirmação, campo, arquivo, carregar, jobs).
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api', () => ({
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
  historico_jobs: vi.fn(),
}))

import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { CampoArquivo } from '@/componentes/comum/campo_arquivo'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'
import { use_carregar } from '@/hooks/use_carregar'
import { use_confirmar } from '@/hooks/use_confirmar'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'

const job = (extra: Partial<JobFila>): JobFila => ({
  id: 'j', nome: 'n', gpu: null, prioridade: 'batch', status: 'pendente',
  mensagem: null, sugestao: null, referencia: null, ...extra,
})

describe('AlertaErro', () => {
  it('mostra a mensagem de um Error e some sem erro', () => {
    const { rerender } = render(<AlertaErro erro={new Error('Falhou feio')} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou feio')
    rerender(<AlertaErro erro={null} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('aceita texto e oferece tentar de novo', async () => {
    const tentar = vi.fn()
    render(<AlertaErro erro="Sem rede" titulo="Erro" on_tentar_de_novo={tentar} />)
    await userEvent.click(screen.getByRole('button', { name: /tentar de novo/i }))
    expect(tentar).toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Sem rede')
  })
})

describe('DialogoConfirmar', () => {
  it('chama on_confirmar e on_cancelar', async () => {
    const ok = vi.fn()
    const cancelar = vi.fn()
    render(
      <DialogoConfirmar aberto titulo="Excluir?" descricao="Não dá para desfazer" texto_confirmar="Excluir"
        on_confirmar={ok} on_cancelar={cancelar} />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(ok).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(cancelar).toHaveBeenCalledTimes(1)
  })
})

describe('use_confirmar', () => {
  function Teste({ on_resultado }: { on_resultado: (v: boolean) => void }) {
    const { confirmar, dialogo } = use_confirmar()
    return (
      <>
        <button onClick={() => void confirmar({ titulo: 'Certeza?', texto_confirmar: 'Sim' }).then(on_resultado)}>abrir</button>
        {dialogo}
      </>
    )
  }
  it('resolve true ao confirmar e false ao cancelar', async () => {
    const r = vi.fn()
    render(<Teste on_resultado={r} />)
    await userEvent.click(screen.getByText('abrir'))
    await userEvent.click(await screen.findByRole('button', { name: 'Sim' }))
    await waitFor(() => expect(r).toHaveBeenLastCalledWith(true))
    await userEvent.click(screen.getByText('abrir'))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(r).toHaveBeenLastCalledWith(false))
  })
})

describe('CampoFormulario', () => {
  it('liga rótulo e aria-describedby com ajuda e erro', () => {
    render(
      <CampoFormulario rotulo="Nome" id="nome" ajuda="Como aparece" erro="Obrigatório">
        <input />
      </CampoFormulario>,
    )
    const campo = screen.getByLabelText('Nome')
    expect(campo).toHaveAttribute('id', 'nome')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    const ids = (campo.getAttribute('aria-describedby') ?? '').split(' ')
    expect(ids).toHaveLength(2)
    const textos = ids.map((i) => document.getElementById(i)?.textContent)
    expect(textos).toEqual(['Como aparece', 'Obrigatório'])
  })
})

describe('CampoArquivo', () => {
  it('entrega o arquivo escolhido', async () => {
    const escolher = vi.fn()
    render(<CampoArquivo aceitar="image/*" rotulo="Logo" on_escolher={escolher} />)
    const arquivo = new File(['x'], 'logo.png', { type: 'image/png' })
    await userEvent.upload(screen.getByLabelText('Logo'), arquivo)
    expect(escolher).toHaveBeenCalledWith(arquivo)
  })
})

describe('use_carregar', () => {
  it('expõe carregando -> dados e recarrega', async () => {
    const buscar = vi.fn().mockResolvedValueOnce('a').mockResolvedValueOnce('b')
    const { result } = renderHook(() => use_carregar<string>(buscar, []))
    expect(result.current.carregando).toBe(true)
    await waitFor(() => expect(result.current.dados).toBe('a'))
    expect(result.current.carregando).toBe(false)
    await act(() => result.current.recarregar())
    expect(result.current.dados).toBe('b')
  })
  it('expõe o erro', async () => {
    const { result } = renderHook(() => use_carregar<string>(() => Promise.reject(new Error('x')), []))
    await waitFor(() => expect(result.current.erro).toBeInstanceOf(Error))
    expect(result.current.carregando).toBe(false)
  })
  it('aborta ao desmontar e ignora o resultado obsoleto', async () => {
    let sinal!: AbortSignal
    let resolver!: (v: string) => void
    const buscar = (s: AbortSignal) => {
      sinal = s
      return new Promise<string>((r) => { resolver = r })
    }
    const { result, unmount } = renderHook(() => use_carregar<string>(buscar, []))
    unmount()
    expect(sinal.aborted).toBe(true)
    await act(async () => resolver('tarde'))
    expect(result.current.dados).toBeNull()
  })
  it('refaz ao trocar deps e descarta a resposta antiga', async () => {
    const resolvers: Record<string, (v: string) => void> = {}
    const { result, rerender } = renderHook(
      ({ id }) => use_carregar<string>(() => new Promise<string>((r) => { resolvers[id] = r }), [id]),
      { initialProps: { id: 'a' } },
    )
    rerender({ id: 'b' })
    await act(async () => { resolvers.b('B'); resolvers.a('A') })
    expect(result.current.dados).toBe('B')
  })
})

describe('use_jobs_de', () => {
  beforeEach(() => reiniciar_fila())
  it('filtra por projeto e tipo e reage à fila', () => {
    useFilaStore.setState({
      jobs: [
        job({ id: '1', projeto_id: 'p1', referencia: 'voz:p1:cena_1' }),
        job({ id: '2', projeto_id: 'p2', referencia: 'voz:p2:cena_1' }),
        job({ id: '3', projeto_id: 'p1', referencia: 'video:p1:cena_1' }),
      ],
    })
    const { result } = renderHook(() => use_jobs_de({ projeto_id: 'p1', tipo: 'voz' }))
    expect(result.current.map((j) => j.id)).toEqual(['1'])
    act(() => useFilaStore.setState((s) => ({ jobs: [...s.jobs, job({ id: '4', projeto_id: 'p1', referencia: 'voz:p1:cena_2' })] })))
    expect(result.current.map((j) => j.id)).toEqual(['1', '4'])
  })
  it('filtra por referência exata', () => {
    useFilaStore.setState({ jobs: [job({ id: '1', referencia: 'a' }), job({ id: '2', referencia: 'b' })] })
    const { result } = renderHook(() => use_jobs_de({ referencia: 'b' }))
    expect(result.current.map((j) => j.id)).toEqual(['2'])
  })
})
