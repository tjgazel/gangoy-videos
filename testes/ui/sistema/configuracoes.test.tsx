// frontend-react · 4.9 · Configurações e Primeiro uso (porte de testes/ui/configuracoes, cartao_provedor e primeiro_uso).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProvedorListadoApi } from '@compartilhado/contratos/provedores'

const api = vi.hoisted(() => ({
  listar_provedores: vi.fn(),
  salvar_provedor: vi.fn(),
  remover_campo_provedor: vi.fn(),
  obter_workspace: vi.fn(),
  definir_workspace: vi.fn(),
  mover_workspace: vi.fn(),
  abrir_workspace: vi.fn(),
  obter_status: vi.fn(),
}))
vi.mock('@/api', () => ({ ...api }))

import Configuracoes from '@/telas/configuracoes'
import PrimeiroUso from '@/telas/primeiro_uso'
import { CartaoProvedor } from '@/componentes/configuracoes/cartao_provedor'

const youtube = (origem_segredo: 'banco' | 'ambiente' | 'nenhuma' = 'banco'): ProvedorListadoApi => ({
  id: 'youtube',
  nome: 'YouTube',
  secao: 'publicacao',
  testavel: false,
  conta: 'Conta não conectada',
  campos: [
    { id: 'client_id', rotulo: 'Client ID', tipo: 'texto', configurado: true, origem: origem_segredo === 'ambiente' ? 'ambiente' : 'banco', valor: '123-abc.apps.googleusercontent.com' },
    origem_segredo === 'nenhuma'
      ? { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: false, origem: 'nenhuma' }
      : { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: true, origem: origem_segredo, final: 'abcd' },
  ],
})

const YOUTUBE_VAZIO: ProvedorListadoApi = {
  id: 'youtube',
  nome: 'YouTube',
  secao: 'publicacao',
  testavel: false,
  conta: 'Conta não conectada',
  campos: [
    { id: 'client_id', rotulo: 'Client ID', tipo: 'texto', configurado: false, origem: 'nenhuma' },
    { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: false, origem: 'nenhuma' },
  ],
}

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.obter_workspace.mockResolvedValue({ pronto: true, caminho: 'C:\\ws', sugestao: 'C:\\ws' })
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
  const texto = document.body.textContent ?? ''
  expect(texto).not.toMatch(/title=|data-testid=/)
})

describe('configuracoes', () => {
  it('mostra as duas seções, o YouTube "Não configurado" e nenhum cartão de voz', async () => {
    api.listar_provedores.mockResolvedValue([YOUTUBE_VAZIO])
    render(<Configuracoes />)
    const publicacao = await screen.findByTestId('secao-publicacao')
    expect(screen.getByText('Configurações')).toBeTruthy()
    expect(screen.queryByTestId('secao-voz-ia')).toBeNull()
    expect(document.body.textContent).not.toContain('Provedores de voz e IA')
    await within(publicacao).findByText('YouTube')
    expect(publicacao.textContent).toContain('Plataformas de publicação')
    expect(publicacao.textContent).toContain('Não configurado')
    const workspace = screen.getByTestId('secao-workspace-config')
    expect(workspace.textContent).toContain('Pasta de trabalho')
    expect(within(workspace).getByTestId('secao-workspace')).toBeTruthy()
    expect(screen.getAllByTestId('provedor-youtube')).toHaveLength(1)
  })

  it('atualizado de um cartão troca o provedor na lista', async () => {
    api.listar_provedores.mockResolvedValue([YOUTUBE_VAZIO])
    api.salvar_provedor.mockResolvedValue({
      ...YOUTUBE_VAZIO,
      campos: [
        YOUTUBE_VAZIO.campos[0],
        { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: true, origem: 'banco', final: 'abcd' },
      ],
    })
    render(<Configuracoes />)
    await userEvent.type(await screen.findByTestId('campo-client_secret'), 'segredo_1234abcd')
    await userEvent.click(screen.getByTestId('btn-salvar-youtube'))
    const publicacao = screen.getByTestId('secao-publicacao')
    await waitFor(() => expect(within(publicacao).getByTestId('estado-youtube').textContent).toBe('Configurado'))
    expect(publicacao.textContent).not.toContain('Não configurado')
  })

  it('erro de carga aparece em alerta', async () => {
    api.listar_provedores.mockRejectedValue(new Error('fora do ar'))
    render(<Configuracoes />)
    await screen.findByTestId('erro-provedores')
    expect(screen.getByTestId('secao-workspace-config')).toBeTruthy()
  })
})

describe('cartao_provedor', () => {
  it('segredo aparece como ••••abcd e o valor nunca está no DOM', async () => {
    api.salvar_provedor.mockResolvedValue(youtube())
    render(<CartaoProvedor provedor={youtube()} on_atualizado={vi.fn()} />)
    const campo = screen.getByTestId('campo-client_secret') as HTMLInputElement
    expect(campo.type).toBe('password')
    expect(campo.placeholder).toBe('••••abcd')
    expect(campo.value).toBe('')
    expect(screen.getByTestId('estado-youtube').textContent).toBe('Configurado')
    await userEvent.type(campo, 'segredo_123456abcd')
    await userEvent.click(screen.getByTestId('btn-salvar-youtube'))
    await waitFor(() => expect(api.salvar_provedor).toHaveBeenCalledWith('youtube', { client_secret: 'segredo_123456abcd' }))
    await waitFor(() => expect(campo.value).toBe(''))
    expect(document.body.innerHTML).not.toContain('segredo_')
  })

  it('salvar envia só o Client ID quando só ele muda e emite atualizado', async () => {
    const novo = youtube()
    api.salvar_provedor.mockResolvedValue(novo)
    const on = vi.fn()
    render(<CartaoProvedor provedor={youtube()} on_atualizado={on} />)
    const id = screen.getByTestId('campo-client_id') as HTMLInputElement
    expect(id.value).toBe('123-abc.apps.googleusercontent.com')
    await userEvent.clear(id)
    await userEvent.type(id, '456-def.apps.googleusercontent.com')
    await userEvent.click(screen.getByTestId('btn-salvar-youtube'))
    await waitFor(() => expect(on).toHaveBeenCalledWith(novo))
    expect(api.salvar_provedor).toHaveBeenCalledWith('youtube', { client_id: '456-def.apps.googleusercontent.com' })
  })

  it('"Remover chave" chama o DELETE e emite atualizado', async () => {
    const novo = youtube('nenhuma')
    api.remover_campo_provedor.mockResolvedValue(novo)
    const on = vi.fn()
    render(<CartaoProvedor provedor={youtube()} on_atualizado={on} />)
    await userEvent.click(screen.getByTestId('btn-remover-client_secret'))
    await waitFor(() => expect(on).toHaveBeenCalledWith(novo))
    expect(api.remover_campo_provedor).toHaveBeenCalledWith('youtube', 'client_secret')
  })

  it('erro da API aparece num alerta', async () => {
    api.remover_campo_provedor.mockRejectedValue(new Error('Falhou ao remover'))
    render(<CartaoProvedor provedor={youtube()} on_atualizado={vi.fn()} />)
    await userEvent.click(screen.getByTestId('btn-remover-client_secret'))
    expect((await screen.findByTestId('erro-provedor')).textContent).toContain('Falhou ao remover')
  })

  it('mostra "Usando variável de ambiente" sem botão de remover', () => {
    render(<CartaoProvedor provedor={youtube('ambiente')} on_atualizado={vi.fn()} />)
    expect(screen.getByTestId('estado-youtube').textContent).toBe('Usando variável de ambiente')
    expect(screen.queryByTestId('btn-remover-client_secret')).toBeNull()
  })

  it('youtube mostra "Conta não conectada", sem segredo salvo e sem "Testar conexão"', () => {
    render(<CartaoProvedor provedor={youtube('nenhuma')} on_atualizado={vi.fn()} />)
    expect(screen.getByTestId('conta-youtube').textContent).toContain('Conta não conectada')
    expect(screen.queryByTestId('btn-testar-youtube')).toBeNull()
    expect(document.body.textContent).not.toContain('Testar conexão')
    expect((screen.getByTestId('campo-client_secret') as HTMLInputElement).placeholder).toBe('')
  })
})

describe('primeiro_uso', () => {
  it('mostra o caminho padrão, sem lixo, e confirma com definir_workspace', async () => {
    api.obter_workspace.mockResolvedValue({ pronto: false, caminho: null, sugestao: 'C:\\ws\\GangoyVideosWorkspace' })
    api.definir_workspace.mockImplementation(async (caminho: string) => ({ pronto: true, caminho, sugestao: caminho }))
    render(<PrimeiroUso />)
    await screen.findByText('Bem-vindo ao Gangoy Vídeos')
    expect(screen.getByTestId('icone-primeiro-uso').getAttribute('src')).toMatch(/simbolo\.svg|^data:image\/svg/)
    expect(api.obter_workspace).toHaveBeenCalled()
    const campo = screen.getByTestId('workspace-caminho') as HTMLInputElement
    expect(campo.value).toBe('C:\\ws\\GangoyVideosWorkspace')
    await userEvent.click(screen.getByTestId('confirmar-workspace'))
    await waitFor(() => expect(api.definir_workspace).toHaveBeenCalledWith('C:\\ws\\GangoyVideosWorkspace'))
    await waitFor(() => expect(screen.queryByTestId('dialogo-primeiro-uso')).toBeNull())
  })

  it('não abre quando o workspace já está pronto', async () => {
    render(<PrimeiroUso />)
    await waitFor(() => expect(api.obter_workspace).toHaveBeenCalled())
    expect(screen.queryByTestId('dialogo-primeiro-uso')).toBeNull()
  })

  it('com falha de gravação mostra o aviso e "Continuar" fecha', async () => {
    api.obter_workspace.mockResolvedValue({ pronto: false, caminho: null, sugestao: 'C:\\ws' })
    api.definir_workspace.mockResolvedValue({ pronto: true, caminho: 'C:\\ws', sugestao: 'C:\\ws', gravacao: { estado: 'falhou', mensagem: 'sem permissão', sugestao: 'icacls x' } })
    render(<PrimeiroUso />)
    await userEvent.click(await screen.findByTestId('confirmar-workspace'))
    expect((await screen.findByTestId('aviso-permissoes')).textContent).toContain('sem permissão')
    await userEvent.click(screen.getByTestId('confirmar-workspace'))
    await waitFor(() => expect(screen.queryByTestId('dialogo-primeiro-uso')).toBeNull())
  })
})
