// vozes-das-referencias · 4.1 · Descrição da voz pelo perfil do narrador (design D7; spec "Descrição da voz pelo perfil").
import { describe, expect, it } from 'vitest'
import { descrever_voz_narrador, type EntradaDescricaoNarrador } from '../../../backend/voz/descrever_voz_narrador'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'

const resposta = (tracos: string): ReturnType<FuncaoChatOllama> => Promise.resolve({ message: { content: JSON.stringify({ tracos }) } })
const grave: EntradaDescricaoNarrador = {
  genero: 'masculino', faixa_etaria: 'adulto', altura_hz: 90, ppm_fala: 130, variacao_st: null,
  tom: 'misterioso e sério', sotaque: 'brasileiro', idioma_referencia: 'pt', idioma_canal: 'pt', sotaque_escolhido: null,
}

describe('descrever_voz_narrador', () => {
  it('Narrador grave e pausado: homem brasileiro narrador, voz grave, ritmo lento e os traços do modelo', async () => {
    const d = await descrever_voz_narrador(() => resposta('mysterious, serious'), 'm', grave)
    expect(d).toMatch(/Brazilian man/)
    expect(d).toContain('narrator')
    expect(d).toMatch(/deep/)
    expect(d).toMatch(/slow/)
    expect(d).toContain('mysterious')
    expect(d).toContain('serious')
    expect(d.split(/\s+/).length).toBeLessThanOrEqual(30)
  })

  it('Referência em outro idioma: o sotaque do perfil não vale, vale o padrão do canal', async () => {
    const d = await descrever_voz_narrador(() => resposta('calm'), 'm', { ...grave, sotaque: 'americano', idioma_referencia: 'en', idioma_canal: 'pt' })
    expect(d).toMatch(/Brazilian/)
    expect(d).not.toMatch(/American/)
  })

  it('Mesmo idioma: o sotaque do perfil vale; o escolhido pelo usuário vale sempre', async () => {
    const britanico = { ...grave, sotaque: 'britanico' as const, idioma_referencia: 'en', idioma_canal: 'en' as const }
    expect(await descrever_voz_narrador(() => resposta('calm'), 'm', britanico)).toMatch(/British/)
    expect(await descrever_voz_narrador(() => resposta('calm'), 'm', { ...grave, sotaque_escolhido: 'europeu' })).toMatch(/European Portuguese/)
  })

  it('Modelo indisponível ou sem modelo: parte fixa e traços das medidas', async () => {
    for (const d of [
      await descrever_voz_narrador(() => Promise.reject(new Error('fora')), 'm', grave),
      await descrever_voz_narrador(() => resposta('x'), '', grave),
    ]) {
      expect(d).toMatch(/Brazilian man.*narrator/)
      expect(d).toMatch(/deep/)
      expect(d).toMatch(/slow/)
    }
  })

  it('Ritmo rápido, voz aguda e entonação por faixa; medida indefinida não gera traço', async () => {
    const d = await descrever_voz_narrador(() => Promise.reject(new Error('x')), 'm', { ...grave, altura_hz: 190, ppm_fala: 190, variacao_st: 8 })
    expect(d).toMatch(/higher-pitched/)
    expect(d).toMatch(/fast/)
    expect(d).toMatch(/expressive/)
    const calma = await descrever_voz_narrador(() => Promise.reject(new Error('x')), 'm', { ...grave, altura_hz: null, ppm_fala: null, variacao_st: 1 })
    expect(calma).toMatch(/calm, steady/)
    expect(calma).not.toMatch(/pitched|pace/)
  })

  it('Entonação: só o termo do rótulo entra, sem duplicar os do modelo, e a descrição não termina em vírgula', async () => {
    const e = { ...grave, altura_hz: 90, ppm_fala: 130, variacao_st: 5.9 }
    const d = await descrever_voz_narrador(
      () => resposta('warm baritone resonance, unhurried authoritative delivery, measured intonation with gentle emphasis, expressive, dynamic intonation, slow measured pace'), 'm', e)
    expect(d).not.toMatch(/[,\s;.]$/)
    expect(d.match(/intonation/g)).toHaveLength(1)
    expect(d).not.toMatch(/expressive|dynamic|emphasis|measured pace.*measured pace/)
    expect(d).toContain('warm baritone resonance')
    const so_corte = await descrever_voz_narrador(() => resposta('a b c d e f g h i j, k l m n o p q r s t, u v w x y z'), 'm', e)
    expect(so_corte).not.toMatch(/[,\s;.]$/)
    expect(so_corte.split(/\s+/).length).toBeLessThanOrEqual(30)
  })

  it('Cancelamento propaga', async () => {
    const c = new AbortController(); c.abort()
    await expect(descrever_voz_narrador(() => Promise.reject(new Error('x')), 'm', grave, c.signal)).rejects.toThrow()
  })
})
