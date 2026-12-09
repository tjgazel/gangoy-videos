// configuracao-provedores · 2.1 · Cartão genérico de provedor (spec configuracao-provedores — "Seções e
// cartões"; design D6): segredo só com o final, salvar só o alterado, remover chave e estado por origem.
// vozes-padrao · 4.3 · Sem provedor de voz externo: o cartão de referência é o do YouTube, sem teste de conexão.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import type { ProvedorListadoApi } from '../../compartilhado/contratos/provedores'

const api = vi.hoisted(() => ({
  salvar_provedor: vi.fn(),
  remover_campo_provedor: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import CartaoProvedor from '../../frontend/src/componentes/configuracoes/cartao_provedor.vue'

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

// Tipos mínimos do DOM (o tsconfig dos testes não inclui a lib "dom").
interface Entrada { value: string }

beforeEach(() => {
  vi.clearAllMocks()
})

describe('cartao_provedor', () => {
  it('segredo aparece como ••••abcd e o valor nunca está no DOM', async () => {
    api.salvar_provedor.mockResolvedValue(youtube())
    const w = montar(CartaoProvedor, { props: { provedor: youtube() } })
    const campo = w.find('[data-testid="campo-client_secret"] input')
    expect(campo.attributes('type')).toBe('password')
    expect(campo.attributes('placeholder')).toBe('••••abcd')
    expect((campo.element as unknown as Entrada).value).toBe('')
    expect(w.find('[data-testid="estado-youtube"]').text()).toBe('Configurado')
    await campo.setValue('segredo_123456abcd')
    await w.find('[data-testid="btn-salvar-youtube"]').trigger('click')
    await flushPromises()
    expect(api.salvar_provedor).toHaveBeenCalledWith('youtube', { client_secret: 'segredo_123456abcd' })
    expect(w.html()).not.toContain('segredo_')
  })

  it('salvar envia só o Client ID quando só ele muda e emite atualizado', async () => {
    const novo = youtube()
    api.salvar_provedor.mockResolvedValue(novo)
    const w = montar(CartaoProvedor, { props: { provedor: youtube() } })
    const id = w.find('[data-testid="campo-client_id"] input')
    expect((id.element as unknown as Entrada).value).toBe('123-abc.apps.googleusercontent.com')
    await id.setValue('456-def.apps.googleusercontent.com')
    await w.find('[data-testid="btn-salvar-youtube"]').trigger('click')
    await flushPromises()
    expect(api.salvar_provedor).toHaveBeenCalledWith('youtube', { client_id: '456-def.apps.googleusercontent.com' })
    expect(w.emitted('atualizado')?.[0]).toEqual([novo])
  })

  it('"Remover chave" chama o DELETE e emite atualizado', async () => {
    const novo = youtube('nenhuma')
    api.remover_campo_provedor.mockResolvedValue(novo)
    const w = montar(CartaoProvedor, { props: { provedor: youtube() } })
    await w.find('[data-testid="btn-remover-client_secret"]').trigger('click')
    await flushPromises()
    expect(api.remover_campo_provedor).toHaveBeenCalledWith('youtube', 'client_secret')
    expect(w.emitted('atualizado')?.[0]).toEqual([novo])
  })

  it('erro da API aparece num alerta', async () => {
    api.remover_campo_provedor.mockRejectedValue(new Error('Falhou ao remover'))
    const w = montar(CartaoProvedor, { props: { provedor: youtube() } })
    await w.find('[data-testid="btn-remover-client_secret"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="erro-provedor"]').text()).toContain('Falhou ao remover')
  })

  it('mostra "Usando variável de ambiente" sem botão de remover', () => {
    const w = montar(CartaoProvedor, { props: { provedor: youtube('ambiente') } })
    expect(w.find('[data-testid="estado-youtube"]').text()).toBe('Usando variável de ambiente')
    expect(w.find('[data-testid="btn-remover-client_secret"]').exists()).toBe(false)
  })

  it('youtube mostra "Conta não conectada", sem segredo salvo e sem "Testar conexão"', () => {
    const w = montar(CartaoProvedor, { props: { provedor: youtube('nenhuma') } })
    expect(w.find('[data-testid="conta-youtube"]').text()).toContain('Conta não conectada')
    expect(w.find('[data-testid="btn-testar-youtube"]').exists()).toBe(false)
    expect(w.text()).not.toContain('Testar conexão')
    expect(w.find('[data-testid="campo-client_secret"] input').attributes('placeholder')).toBeFalsy()
  })
})
