// formatos · 1.1 · Contrato do formato: limites de `dados` (D2, `.strict()`) e `origem_campos`.
import { describe, expect, it } from 'vitest'
import { dados_formato_schema, origem_campos_schema } from '../../../compartilhado/contratos/formato'
import { dados_formato_padrao_teste } from '../../apoio/formato_padrao'

function com(trecho: (d: ReturnType<typeof dados_formato_padrao_teste>) => void) {
  const d = dados_formato_padrao_teste()
  trecho(d)
  return dados_formato_schema.safeParse(d)
}

describe('dados do formato', () => {
  it('aceita um formato válido', () => {
    expect(dados_formato_schema.safeParse(dados_formato_padrao_teste()).success).toBe(true)
  })

  it('recusa campo desconhecido em qualquer nível', () => {
    expect(com((d) => Object.assign(d, { extra: 1 })).success).toBe(false)
    expect(com((d) => Object.assign(d.forma, { extra: 1 })).success).toBe(false)
    expect(com((d) => Object.assign(d.corpo, { extra: 1 })).success).toBe(false)
    expect(com((d) => Object.assign(d.estilo_cena, { extra: 1 })).success).toBe(false)
  })

  it('limites da forma', () => {
    expect(com((d) => { d.forma.gancho = 'x'.repeat(201) }).success).toBe(false)
    expect(com((d) => { d.forma.gancho = 'x'.repeat(200) }).success).toBe(true)
    expect(com((d) => { d.forma.fechamento = 'x'.repeat(201) }).success).toBe(false)
    for (const v of [4, 61]) expect(com((d) => { d.forma.promessa_s = v }).success).toBe(false)
    for (const v of [5, 60]) expect(com((d) => { d.forma.promessa_s = v }).success).toBe(true)
    for (const v of [99, 201]) expect(com((d) => { d.forma.ppm = v }).success).toBe(false)
    for (const v of [100, 200]) expect(com((d) => { d.forma.ppm = v }).success).toBe(true)
    for (const v of [2, 11, 5.5]) expect(com((d) => { d.forma.duracao_min = v }).success).toBe(false)
    for (const v of [3, 10]) expect(com((d) => { d.forma.duracao_min = v }).success).toBe(true)
  })

  it('corpo, falas, tom e lições', () => {
    expect(com((d) => { (d.corpo as { tipo: string }).tipo = 'outro' }).success).toBe(false)
    for (const t of ['livre', 'lista', 'cronologia', 'misterio'] as const) expect(com((d) => { d.corpo.tipo = t }).success).toBe(true)
    expect(com((d) => { d.corpo.orientacao = 'x'.repeat(301) }).success).toBe(false)
    expect(com((d) => { (d as { falas: string }).falas = 'coro' }).success).toBe(false)
    expect(com((d) => { d.falas = 'so_narrador' }).success).toBe(true)
    expect(com((d) => { d.tom = 'x'.repeat(201) }).success).toBe(false)
    expect(com((d) => { d.licoes = ['a', 'b', 'c', 'd', 'e', 'f'] }).success).toBe(false)
    expect(com((d) => { d.licoes = ['x'.repeat(161)] }).success).toBe(false)
    expect(com((d) => { d.licoes = [] }).success).toBe(true)
  })

  it('estilo de cena', () => {
    expect(com((d) => { d.estilo_cena.proporcao_grafico = 0.51 }).success).toBe(false)
    expect(com((d) => { d.estilo_cena.proporcao_grafico = 0.5 }).success).toBe(true)
    expect(com((d) => { d.estilo_cena.proporcao_grafico = -0.1 }).success).toBe(false)
    expect(com((d) => { d.estilo_cena.proporcao_video_ia = 0.31 }).success).toBe(false)
    expect(com((d) => { d.estilo_cena.proporcao_video_ia = 0.3 }).success).toBe(true)
    expect(com((d) => { (d.estilo_cena.graficos as string[]) = ['mapa'] }).success).toBe(false)
    expect(com((d) => { d.estilo_cena.graficos = ['cartela', 'numero', 'citacao', 'lista'] }).success).toBe(true)
    expect(com((d) => { d.estilo_cena.clima_musica = 'x'.repeat(161) }).success).toBe(false)
    expect(com((d) => { (d.estilo_cena.efeitos as string) = 'muitos' }).success).toBe(false)
    for (const e of ['nenhum', 'poucos', 'frequentes'] as const) expect(com((d) => { d.estilo_cena.efeitos = e }).success).toBe(true)
  })
})

describe('origem dos campos', () => {
  it('aceita pronto, medido, ia e voce por caminho de campo', () => {
    const r = origem_campos_schema.safeParse({ 'forma.ppm': 'medido', 'forma.gancho': 'ia', tom: 'voce', falas: 'pronto' })
    expect(r.success).toBe(true)
  })
  it('recusa origem desconhecida', () => {
    expect(origem_campos_schema.safeParse({ 'forma.ppm': 'copia' }).success).toBe(false)
  })
})
