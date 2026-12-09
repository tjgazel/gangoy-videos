// endurecer-app · 4.3 · Token de sessão no processo main (sem importar `electron`).
import { describe, expect, it, vi } from 'vitest'
import { gerar_token, token_da_execucao } from '../../electron/main/sessao'

describe('gerar_token', () => {
  it('tem_64_hex_e_muda_a_cada_chamada', () => {
    const a = gerar_token()
    const b = gerar_token()
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(b).toMatch(/^[0-9a-f]{64}$/)
    expect(a).not.toBe(b)
  })
})

describe('token_da_execucao', () => {
  it('em_dev_usa_GANGOY_TOKEN', () => {
    expect(token_da_execucao({ GANGOY_TOKEN: 'abc' }, false)).toBe('abc')
  })

  it('em_dev_sem_variavel_avisa_e_gera', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const t = token_da_execucao({}, false)
    expect(t).toMatch(/^[0-9a-f]{64}$/)
    expect(aviso).toHaveBeenCalled()
    aviso.mockRestore()
  })

  it('empacotado_gera_novo_e_ignora_a_variavel', () => {
    const t = token_da_execucao({ GANGOY_TOKEN: 'abc' }, true)
    expect(t).toMatch(/^[0-9a-f]{64}$/)
    expect(t).not.toBe('abc')
    expect(token_da_execucao({}, true)).not.toBe(t)
  })
})
