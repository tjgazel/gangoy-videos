// configuracao-provedores · 2.1 · Cartão genérico de provedor (spec configuracao-provedores — "Seções e
// cartões" e "Testar conexão do ElevenLabs"; design D6): segredo só com o final, salvar só o alterado,
// remover chave, estado por origem e mensagens do teste de conexão.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import type { ProvedorListadoApi } from '../../compartilhado/contratos/provedores'

const api = vi.hoisted(() => ({
  salvar_provedor: vi.fn(),
  remover_campo_provedor: vi.fn(),
  testar_conexao_eleven: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import CartaoProvedor from '../../frontend/src/componentes/configuracoes/cartao_provedor.vue'

const eleven = (origem_chave: 'banco' | 'ambiente' | 'nenhuma' = 'banco'): ProvedorListadoApi => ({
  id: 'elevenlabs',
  nome: 'ElevenLabs',
  secao: 'voz_ia',
  testavel: true,
  campos: [
    origem_chave === 'nenhuma'
      ? { id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', configurado: false, origem: 'nenhuma' }
      : { id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', configurado: true, origem: origem_chave, final: 'abcd' },
    { id: 'cota', rotulo: 'Cota mensal', tipo: 'numero', configurado: false, origem: 'padrao', valor: 10000 },
  ],
})

const YOUTUBE: ProvedorListadoApi = {
  id: 'youtube',
  nome: 'YouTube',
  secao: 'publicacao',
  testavel: false,
  conta: 'Conta não conectada',
  campos: [
    { id: 'client_id', rotulo: 'Client ID', tipo: 'texto', configurado: true, origem: 'banco', valor: '123-abc.apps.googleusercontent.com' },
    { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: false, origem: 'nenhuma' },
  ],
}

// Tipos mínimos do DOM (o tsconfig dos testes não inclui a lib "dom").
interface Entrada { value: string }

beforeEach(() => {
  vi.clearAllMocks()
})

describe('cartao_provedor', () => {
  it('segredo aparece como ••••abcd e o valor nunca está no DOM', async () => {
    api.salvar_provedor.mockResolvedValue(eleven())
    const w = montar(CartaoProvedor, { props: { provedor: eleven() } })
    const campo = w.find('[data-testid="campo-chave"] input')
    expect(campo.attributes('type')).toBe('password')
    expect(campo.attributes('placeholder')).toBe('••••abcd')
    expect((campo.element as unknown as Entrada).value).toBe('')
    expect(w.find('[data-testid="estado-elevenlabs"]').text()).toBe('Configurado')
    await campo.setValue('sk_segredo123abcd')
    await w.find('[data-testid="btn-salvar-elevenlabs"]').trigger('click')
    await flushPromises()
    expect(api.salvar_provedor).toHaveBeenCalledWith('elevenlabs', { chave: 'sk_segredo123abcd' })
    expect(w.html()).not.toContain('sk_')
  })

  it('salvar envia só a cota quando só ela muda e emite atualizado', async () => {
    const novo = eleven()
    api.salvar_provedor.mockResolvedValue(novo)
    const w = montar(CartaoProvedor, { props: { provedor: eleven() } })
    const cota = w.find('[data-testid="campo-cota"] input')
    expect((cota.element as unknown as Entrada).value).toBe('10000')
    await cota.setValue('20000')
    await w.find('[data-testid="btn-salvar-elevenlabs"]').trigger('click')
    await flushPromises()
    expect(api.salvar_provedor).toHaveBeenCalledWith('elevenlabs', { cota: 20000 })
    expect(w.emitted('atualizado')?.[0]).toEqual([novo])
  })

  it('"Remover chave" chama o DELETE e emite atualizado', async () => {
    const novo = eleven('nenhuma')
    api.remover_campo_provedor.mockResolvedValue(novo)
    const w = montar(CartaoProvedor, { props: { provedor: eleven() } })
    await w.find('[data-testid="btn-remover-chave"]').trigger('click')
    await flushPromises()
    expect(api.remover_campo_provedor).toHaveBeenCalledWith('elevenlabs', 'chave')
    expect(w.emitted('atualizado')?.[0]).toEqual([novo])
  })

  it('erro da API aparece num alerta', async () => {
    api.remover_campo_provedor.mockRejectedValue(new Error('Falhou ao remover'))
    const w = montar(CartaoProvedor, { props: { provedor: eleven() } })
    await w.find('[data-testid="btn-remover-chave"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="erro-provedor"]').text()).toContain('Falhou ao remover')
  })

  it('mostra "Usando variável de ambiente" sem botão de remover', () => {
    const w = montar(CartaoProvedor, { props: { provedor: eleven('ambiente') } })
    expect(w.find('[data-testid="estado-elevenlabs"]').text()).toBe('Usando variável de ambiente')
    expect(w.find('[data-testid="btn-remover-chave"]').exists()).toBe(false)
  })

  it('mostra "Não configurado" sem chave', () => {
    const w = montar(CartaoProvedor, { props: { provedor: eleven('nenhuma') } })
    expect(w.find('[data-testid="estado-elevenlabs"]').text()).toBe('Não configurado')
  })

  it.each([
    [{ ok: true, mensagem: 'Conexão ok', vozes: 42 }, 'Conexão ok (42 vozes)'],
    [{ ok: false, mensagem: 'Chave inválida' }, 'Chave inválida'],
    [{ ok: false, mensagem: 'Sem conexão com o ElevenLabs' }, 'Sem conexão com o ElevenLabs'],
  ])('"Testar conexão" mostra a mensagem %#', async (resposta, esperado) => {
    api.testar_conexao_eleven.mockResolvedValue(resposta)
    const w = montar(CartaoProvedor, { props: { provedor: eleven() } })
    await w.find('[data-testid="btn-testar-elevenlabs"]').trigger('click')
    await flushPromises()
    expect(api.testar_conexao_eleven).toHaveBeenCalled()
    expect(w.find('[data-testid="resultado-teste"]').text()).toBe(esperado)
  })

  it('youtube mostra "Conta não conectada", o Client ID inteiro e não tem "Testar conexão"', () => {
    const w = montar(CartaoProvedor, { props: { provedor: YOUTUBE } })
    expect(w.find('[data-testid="conta-youtube"]').text()).toContain('Conta não conectada')
    const id = w.find('[data-testid="campo-client_id"] input')
    expect((id.element as unknown as Entrada).value).toBe('123-abc.apps.googleusercontent.com')
    expect(w.find('[data-testid="btn-testar-youtube"]').exists()).toBe(false)
    expect(w.find('[data-testid="campo-client_secret"] input').attributes('placeholder')).toBeFalsy()
  })
})
