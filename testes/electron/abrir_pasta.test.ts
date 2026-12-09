// voz-e-montagem-na-tela · 5.1 e 5.2 · Abrir pasta restrita ao workspace (D14).
// Os caminhos são escritos com "/" e convertidos por `w` para o separador do win32.
import { describe, expect, it, vi } from 'vitest'
import { abrir_pasta_validada, validar_caminho_workspace } from '../../electron/main/abrir_pasta'

const WS = w('D:/GangoyVideosWorkspace')
function w(s: string): string {
  return s.replaceAll('/', String.fromCharCode(92))
}
const validar = (caminho: string, ws = WS, plat: NodeJS.Platform = 'win32') => validar_caminho_workspace(w(caminho), ws, plat)

describe('validar_caminho_workspace', () => {
  it('aceita_arquivo_no_workspace', () => {
    expect(validar('D:/GangoyVideosWorkspace/projetos/p1/final.mp4')).toEqual({ ok: true, pasta: w('D:/GangoyVideosWorkspace/projetos/p1') })
  })

  it('aceita_pasta_no_workspace', () => {
    expect(validar('D:/GangoyVideosWorkspace/projetos/p1')).toEqual({ ok: true, pasta: w('D:/GangoyVideosWorkspace/projetos/p1') })
  })

  it('recusa_ponto_ponto', () => {
    expect(validar('D:/GangoyVideosWorkspace/projetos/../../Windows').ok).toBe(false)
  })

  it('recusa_prefixo_parecido', () => {
    expect(validar('D:/GangoyVideosWorkspace2/x').ok).toBe(false)
  })

  it('recusa_outro_disco', () => {
    expect(validar('E:/GangoyVideosWorkspace/x').ok).toBe(false)
  })

  it('recusa_relativo', () => {
    expect(validar('projetos/p1').ok).toBe(false)
  })

  it('ignora_maiusculas_no_win32', () => {
    expect(validar('d:/gangoyvideosworkspace/projetos/p1').ok).toBe(true)
    expect(validar_caminho_workspace('/ws/Projetos', '/ws/projetos', 'linux').ok).toBe(false)
  })
})

describe('abrir_pasta_validada', () => {
  const resposta = (caminho: string | null) => ({ ok: true, json: async () => ({ pronto: true, caminho }) }) as Response

  it('abrir_usa_workspace_da_api', async () => {
    const fetch_fake = vi.fn(async () => resposta(WS))
    const abrir = vi.fn(async () => '')
    const r = await abrir_pasta_validada(w('D:/GangoyVideosWorkspace/projetos/p1/final.mp4'), { fetch: fetch_fake, abrir, plataforma: 'win32', token: 'T' })
    expect(r).toEqual({ ok: true })
    expect(fetch_fake).toHaveBeenCalledWith('http://127.0.0.1:8787/api/workspace', { headers: { 'X-Gangoy-Token': 'T' } })
    expect(abrir).toHaveBeenCalledWith(w('D:/GangoyVideosWorkspace/projetos/p1'))
  })

  it('recusa_sem_chamar_abrir', async () => {
    const abrir = vi.fn(async () => '')
    const r = await abrir_pasta_validada(w('C:/Windows'), { fetch: vi.fn(async () => resposta(WS)), abrir, plataforma: 'win32', token: 'T' })
    expect(r.ok).toBe(false)
    expect(r.erro).toBeTruthy()
    expect(abrir).not.toHaveBeenCalled()
  })

  it('recusa_sem_workspace_ou_api_fora', async () => {
    const abrir = vi.fn(async () => '')
    expect((await abrir_pasta_validada(WS, { fetch: vi.fn(async () => resposta(null)), abrir, plataforma: 'win32', token: 'T' })).ok).toBe(false)
    const quebrado = vi.fn(async () => {
      throw new Error('api fora')
    })
    expect((await abrir_pasta_validada(WS, { fetch: quebrado, abrir, plataforma: 'win32', token: 'T' })).ok).toBe(false)
    expect(abrir).not.toHaveBeenCalled()
  })

  it('repassa_erro_do_shell', async () => {
    const r = await abrir_pasta_validada(WS, { fetch: vi.fn(async () => resposta(WS)), abrir: vi.fn(async () => 'falhou'), plataforma: 'win32', token: 'T' })
    expect(r).toEqual({ ok: false, erro: 'falhou' })
  })
})
