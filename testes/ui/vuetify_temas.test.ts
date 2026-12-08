// Tarefa 1.2 · Temas estudio_escuro e estudio_claro com defaults globais (design-estudio: temas de estúdio).
import { describe, expect, it } from 'vitest'
import { criar_vuetify } from '../../frontend/src/vuetify'

describe('temas do Vuetify', () => {
  it('tema padrão é estudio_escuro', () => {
    const vuetify = criar_vuetify()
    const temas = vuetify.theme.themes.value as Record<string, any>

    expect(vuetify.theme.global.name.value).toBe('estudio_escuro')
    expect(temas.estudio_escuro.colors.background).toBe('#0E0F13')
    expect(temas.estudio_escuro.colors.primary).toBe('#F5A524')
    expect(temas.estudio_escuro.dark).toBe(true)
  })

  it('o tema claro existe e os temas antigos saíram', () => {
    const vuetify = criar_vuetify()
    const temas = vuetify.theme.themes.value as Record<string, any>

    expect(temas.estudio_claro.dark).toBe(false)
    expect(temas.claro).toBeUndefined()
    expect(temas.escuro).toBeUndefined()
  })

  it('botões sem caixa alta por padrão', () => {
    const vuetify = criar_vuetify()
    const defaults = (vuetify.defaults as any).value

    expect(String(defaults.VBtn?.class ?? '')).toContain('text-none')
  })
})
