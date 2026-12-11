// vozes-automaticas · 3.1 · Descrição da voz pela ficha (design D7): moldura fixa + traços do modelo.
import { describe, expect, it } from 'vitest'
import { PALAVRAS_GRAVES, ajustar_altura, descrever_voz, moldura, type FichaVoz } from '../../../backend/voz/descrever_voz'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'

const resposta = (tracos: string): ReturnType<FuncaoChatOllama> => Promise.resolve({ message: { content: JSON.stringify({ tracos }) } })
const menino: FichaVoz = { nome: 'Davi', genero: 'masculino', faixa_etaria: 'crianca', descricao_visual_en: 'shy boy with glasses' }

describe('moldura', () => {
  it('cita o sotaque do idioma, o gênero e a faixa', () => {
    expect(moldura('masculino', 'crianca', 'pt')).toMatch(/Brazilian boy.*child male voice/)
    expect(moldura('feminino', 'idoso', 'en')).toMatch(/American.*lady.*female voice/)
    expect(moldura('masculino', 'adulto', 'en')).toMatch(/American.*man.*male voice/)
  })
})

describe('descrever_voz: fim da descrição', () => {
  it('corte nas 30 palavras não deixa vírgula no fim', async () => {
    for (let n = 1; n <= 30; n++) {
      const tracos = `${Array.from({ length: n }, (_, i) => `a${i}`).join(' ')}, ${Array.from({ length: 30 }, (_, i) => `b${i}`).join(' ')}`
      const d = await descrever_voz(() => Promise.resolve({ message: { content: JSON.stringify({ tracos }) } }), 'm', { nome: 'x', genero: 'masculino', faixa_etaria: 'adulto' }, 'en')
      expect(d, `n=${n}`).not.toMatch(/[,;.\s]$/)
      expect(d.split(/\s+/).length).toBeLessThanOrEqual(30)
    }
  })
})

describe('descrever_voz', () => {
  it('Menino de canal em português: tira "whispery" e "slow", mantém "shy"', async () => {
    const d = await descrever_voz(() => resposta('whispery, slow and shy'), 'm', menino, 'pt')
    expect(d).toMatch(/Brazilian boy/)
    expect(d).toContain('shy')
    expect(d).not.toMatch(/whispery|slow/)
  })

  it('adulto mantém os traços como vieram', async () => {
    const d = await descrever_voz(() => resposta('deep, slow, calm'), 'm', { ...menino, faixa_etaria: 'adulto' }, 'en')
    expect(d).toContain('deep')
    expect(d).toContain('American')
  })

  it('Modelo indisponível: usa só a moldura', async () => {
    const d = await descrever_voz(() => Promise.reject(new Error('fora')), 'm', menino, 'pt')
    expect(d).toBe(moldura('masculino', 'crianca', 'pt'))
    expect(await descrever_voz(() => resposta(''), 'm', menino, 'pt')).toBe(moldura('masculino', 'crianca', 'pt'))
    expect(await descrever_voz(() => resposta('x'), '', menino, 'pt')).toBe(moldura('masculino', 'crianca', 'pt'))
  })

  it('cancelamento propaga em vez de cair na moldura', async () => {
    const c = new AbortController(); c.abort()
    await expect(descrever_voz(() => Promise.reject(new Error('x')), 'm', menino, 'pt', c.signal)).rejects.toThrow()
  })

  it('corta em 30 palavras e envia nome, gênero, faixa e descrição ao modelo', async () => {
    let pedido: unknown
    const longo = Array.from({ length: 60 }, (_, i) => `t${i}`).join(' ')
    const d = await descrever_voz((p) => { pedido = p; return resposta(longo) }, 'm', menino, 'pt')
    expect(d.split(/\s+/).length).toBeLessThanOrEqual(30)
    const texto = JSON.stringify(pedido)
    for (const parte of ['Davi', 'masculino', 'crianca', 'shy boy with glasses']) expect(texto).toContain(parte)
  })

  it('PALAVRAS_GRAVES inclui whispery, slow e deep', () => {
    for (const p of ['whispery', 'slow', 'deep']) expect(PALAVRAS_GRAVES).toContain(p)
  })
})

describe('ajustar_altura', () => {
  it('mais aguda acrescenta "high-pitched, bright voice"', () => {
    expect(ajustar_altura('A boy', 'mais_aguda')).toBe('A boy, high-pitched, bright voice')
  })
  it('mais grave acrescenta "lower-pitched, warm voice"', () => {
    expect(ajustar_altura('A man', 'mais_grave')).toBe('A man, lower-pitched, warm voice')
  })
})

describe('moldura com sotaque (vozes-das-referencias 4.1)', () => {
  it('o sotaque escolhido troca o do idioma', () => {
    expect(moldura('masculino', 'adulto', 'pt', 'europeu')).toMatch(/European Portuguese man/)
    expect(moldura('feminino', 'adulto', 'en', 'britanico')).toMatch(/^A British woman/)
    expect(moldura('masculino', 'adulto', 'en', 'americano')).toMatch(/^An American man/)
    expect(moldura('masculino', 'adulto', 'pt', 'brasileiro')).toMatch(/^A Brazilian man/)
  })
  it('sem sotaque vale o padrão do idioma', () => {
    expect(moldura('masculino', 'adulto', 'pt')).toMatch(/^A Brazilian man/)
  })
})
