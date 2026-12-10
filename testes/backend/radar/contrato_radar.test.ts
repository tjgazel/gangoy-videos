// descobrir-canais · 1.1 · Contrato do radar (spec radar-nichos: "Temas cadastrados" e "Termos de
// busca sugeridos e revisados"). Só validação do zod; sem banco nem rede.
import { describe, expect, it } from 'vitest'
import {
  esquema_parecer,
  esquema_tema_entrada,
  esquema_termos,
  esquema_triagem,
} from '../../../compartilhado/contratos'

const tema = {
  nome: 'Mistérios históricos',
  palavras_chave: ['mistério', 'história', 'enigma'],
  exclusoes: ['gameplay', 'react'],
  idiomas: ['pt', 'en'],
}

const parecer = {
  oportunidade: 'media',
  saturacao: 'alta',
  riscos: ['nicho concentrado'],
  angulos: ['a', 'b', 'c'],
  resumo: 'Nicho concorrido, mas com espaço para canais novos.',
}

describe('esquema_tema_entrada', () => {
  it('aceita um tema completo e o canal opcional', () => {
    expect(esquema_tema_entrada.safeParse(tema).success).toBe(true)
    expect(esquema_tema_entrada.safeParse({ ...tema, canal_id: 'c1' }).success).toBe(true)
    expect(esquema_tema_entrada.safeParse({ ...tema, canal_id: null }).success).toBe(true)
  })

  it('recusa nome vazio, sem palavra-chave ou com mais de 10', () => {
    expect(esquema_tema_entrada.safeParse({ ...tema, nome: '  ' }).success).toBe(false)
    expect(esquema_tema_entrada.safeParse({ ...tema, palavras_chave: [] }).success).toBe(false)
    const onze = Array.from({ length: 11 }, (_, i) => `p${i}`)
    expect(esquema_tema_entrada.safeParse({ ...tema, palavras_chave: onze }).success).toBe(false)
  })

  it('aceita até 20 exclusões e recusa 21', () => {
    const vinte = Array.from({ length: 20 }, (_, i) => `x${i}`)
    expect(esquema_tema_entrada.safeParse({ ...tema, exclusoes: vinte }).success).toBe(true)
    expect(esquema_tema_entrada.safeParse({ ...tema, exclusoes: [...vinte, 'x20'] }).success).toBe(false)
  })

  it('exige idiomas pt e/ou en, sem repetir', () => {
    expect(esquema_tema_entrada.safeParse({ ...tema, idiomas: [] }).success).toBe(false)
    expect(esquema_tema_entrada.safeParse({ ...tema, idiomas: ['es'] }).success).toBe(false)
    expect(esquema_tema_entrada.safeParse({ ...tema, idiomas: ['pt', 'pt'] }).success).toBe(false)
    expect(esquema_tema_entrada.safeParse({ ...tema, idiomas: ['en'] }).success).toBe(true)
  })

  it('recusa campo desconhecido', () => {
    expect(esquema_tema_entrada.safeParse({ ...tema, extra: 1 }).success).toBe(false)
  })
})

describe('esquema_termos', () => {
  const termos = (n: number) => Array.from({ length: n }, (_, i) => `termo ${i}`)

  it('aceita de 1 a 10 termos por idioma', () => {
    expect(esquema_termos.safeParse({ pt: termos(1), en: termos(10) }).success).toBe(true)
    expect(esquema_termos.safeParse({ pt: termos(3) }).success).toBe(true)
  })

  it('recusa 11 termos, lista vazia e termo de mais de 80 caracteres', () => {
    expect(esquema_termos.safeParse({ pt: termos(11) }).success).toBe(false)
    expect(esquema_termos.safeParse({ pt: [] }).success).toBe(false)
    expect(esquema_termos.safeParse({ pt: ['a'.repeat(80)] }).success).toBe(true)
    expect(esquema_termos.safeParse({ pt: ['a'.repeat(81)] }).success).toBe(false)
    expect(esquema_termos.safeParse({ pt: [''] }).success).toBe(false)
  })

  it('recusa idioma fora de pt e en', () => {
    expect(esquema_termos.safeParse({ es: termos(2) }).success).toBe(false)
  })

  it('o tema aceita termos revisados e recusa 11 em pt', () => {
    expect(esquema_tema_entrada.safeParse({ ...tema, termos: { pt: termos(5), en: termos(5) } }).success).toBe(true)
    expect(esquema_tema_entrada.safeParse({ ...tema, termos: { pt: termos(11) } }).success).toBe(false)
  })
})

describe('esquema_parecer', () => {
  it('aceita um parecer válido', () => {
    expect(esquema_parecer.safeParse(parecer).success).toBe(true)
  })

  it('recusa oportunidade fora da lista, mais de 3 riscos e ângulos diferentes de 3', () => {
    expect(esquema_parecer.safeParse({ ...parecer, oportunidade: 'enorme' }).success).toBe(false)
    expect(esquema_parecer.safeParse({ ...parecer, riscos: ['a', 'b', 'c', 'd'] }).success).toBe(false)
    expect(esquema_parecer.safeParse({ ...parecer, angulos: ['a', 'b'] }).success).toBe(false)
  })

  it('limita o resumo a 400 caracteres', () => {
    expect(esquema_parecer.safeParse({ ...parecer, resumo: 'a'.repeat(400) }).success).toBe(true)
    expect(esquema_parecer.safeParse({ ...parecer, resumo: 'a'.repeat(401) }).success).toBe(false)
  })
})

describe('esquema_triagem', () => {
  const triagem = { veredito: 'sim', tem_rosto: false, estilo: 'animação 2D', motivo: 'Só ilustrações e narração.' }

  it('aceita sim, nao e incerto', () => {
    for (const veredito of ['sim', 'nao', 'incerto']) {
      expect(esquema_triagem.safeParse({ ...triagem, veredito }).success).toBe(true)
    }
  })

  it('recusa veredito fora da lista e campo faltando', () => {
    expect(esquema_triagem.safeParse({ ...triagem, veredito: 'talvez' }).success).toBe(false)
    expect(esquema_triagem.safeParse({ veredito: 'sim' }).success).toBe(false)
  })
})
