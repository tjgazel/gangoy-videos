// descobrir-canais · 6.1 · Cartão do YouTube: API key separada do OAuth, teste da chave e modal das credenciais.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProvedorListadoApi } from '@compartilhado/contratos/provedores'

const api = vi.hoisted(() => ({
  ErroApi: class ErroApi extends Error {
    constructor(message: string, public faltantes?: number[], public sugestao?: string) {
      super(message)
    }
  },
  salvar_provedor: vi.fn(),
  remover_campo_provedor: vi.fn(),
  testar_api_key_youtube: vi.fn(),
}))
vi.mock('@/api', () => ({ ...api }))

import { CartaoProvedor } from '@/componentes/configuracoes/cartao_provedor'

const youtube = (api_key: boolean, oauth: boolean): ProvedorListadoApi => ({
  id: 'youtube',
  nome: 'YouTube',
  secao: 'publicacao',
  testavel: false,
  conta: 'Conta não conectada',
  credenciais: { api_key, oauth },
  campos: [
    api_key
      ? { id: 'api_key', rotulo: 'API key', tipo: 'segredo', configurado: true, origem: 'banco', final: 'wxyz' }
      : { id: 'api_key', rotulo: 'API key', tipo: 'segredo', configurado: false, origem: 'nenhuma' },
    { id: 'client_id', rotulo: 'Client ID', tipo: 'texto', configurado: oauth, origem: oauth ? 'banco' : 'nenhuma' },
    { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: oauth, origem: oauth ? 'banco' : 'nenhuma' },
  ],
})

beforeEach(() => {
  api.salvar_provedor.mockReset()
  api.remover_campo_provedor.mockReset()
  api.testar_api_key_youtube.mockReset()
})

describe('cartão do YouTube', () => {
  it('separa a API key do OAuth e mostra o estado de cada credencial', () => {
    render(<CartaoProvedor provedor={youtube(true, false)} on_atualizado={vi.fn()} />)
    const chave = screen.getByTestId('grupo-api-key')
    const oauth = screen.getByTestId('grupo-oauth')
    expect(within(chave).getByTestId('campo-api_key')).toBeTruthy()
    expect(within(oauth).getByTestId('campo-client_id')).toBeTruthy()
    expect(within(oauth).getByTestId('campo-client_secret')).toBeTruthy()
    expect(within(oauth).queryByTestId('campo-api_key')).toBeNull()
    expect(screen.getByTestId('estado-api-key').textContent).toBe('API key: configurada')
    expect(screen.getByTestId('estado-oauth').textContent).toBe('OAuth: não configurado')
  })

  it('"Testar chave" com sucesso mostra a confirmação', async () => {
    api.testar_api_key_youtube.mockResolvedValue({ ok: true })
    render(<CartaoProvedor provedor={youtube(true, true)} on_atualizado={vi.fn()} />)
    await userEvent.click(screen.getByTestId('btn-testar-api-key'))
    expect((await screen.findByTestId('resultado-api-key')).textContent).toContain('A chave funciona.')
    expect(api.testar_api_key_youtube).toHaveBeenCalledTimes(1)
  })

  it('"Testar chave" recusada mostra o erro e a sugestão', async () => {
    api.testar_api_key_youtube.mockResolvedValue({ ok: false, erro: 'A chave foi recusada pelo YouTube.', sugestao: 'Veja o modal das credenciais.' })
    render(<CartaoProvedor provedor={youtube(true, true)} on_atualizado={vi.fn()} />)
    await userEvent.click(screen.getByTestId('btn-testar-api-key'))
    const alerta = await screen.findByTestId('erro-api-key')
    expect(alerta.textContent).toContain('A chave foi recusada pelo YouTube.')
    expect(alerta.textContent).toContain('Veja o modal das credenciais.')
  })

  it('sem chave (409) mostra a mensagem do servidor', async () => {
    api.testar_api_key_youtube.mockRejectedValue(new api.ErroApi('Cadastre a API key do YouTube em Configurações.', undefined, 'Salve a chave e teste de novo.'))
    render(<CartaoProvedor provedor={youtube(false, false)} on_atualizado={vi.fn()} />)
    await userEvent.click(screen.getByTestId('btn-testar-api-key'))
    expect((await screen.findByTestId('erro-api-key')).textContent).toContain('Cadastre a API key do YouTube em Configurações.')
  })

  it('o modal mostra as 4 etapas e os links https abrem em janela externa', async () => {
    render(<CartaoProvedor provedor={youtube(false, false)} on_atualizado={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Como conseguir as credenciais' }))
    const modal = await screen.findByRole('dialog')
    expect(within(modal).getAllByTestId('etapa-credenciais')).toHaveLength(4)
    const links = within(modal).getAllByRole('link')
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\/(console\.cloud\.google\.com|developers\.google\.com)\//)
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toContain('noopener')
    }
    await waitFor(() => expect(within(modal).getByText(/API key.*leitura|leitura.*API key/i)).toBeTruthy())
  })
})
