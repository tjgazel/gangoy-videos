// episodios-e-documento · 3.1 · Extração e divisão do texto do documento (D5 e D6).
import { describe, expect, it } from 'vitest'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import {
  dividir_em_blocos,
  dividir_em_partes,
  dividir_paginas_em_partes,
  extrair_paginas,
  LIMITE_DOCUMENTO,
  normalizar,
  recortar,
  resolver_intervalo,
} from '../../../backend/documento/documento'

const bytes = (s: string) => new TextEncoder().encode(s)

// PDF mínimo (Helvetica) com um conteúdo por página; `rotulos` vira /PageLabels no catálogo.
function montar_pdf(conteudo: string | string[], rotulos?: string): Uint8Array {
  const conteudos = Array.isArray(conteudo) ? conteudo : [conteudo]
  const n = conteudos.length
  const fonte = 3 + 2 * n
  const objs = [
    `<< /Type /Catalog /Pages 2 0 R${rotulos ? ` /PageLabels ${rotulos}` : ''} >>`,
    `<< /Type /Pages /Kids [${conteudos.map((_, i) => `${3 + 2 * i} 0 R`).join(' ')}] /Count ${n} >>`,
    ...conteudos.flatMap((c, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${4 + 2 * i} 0 R /Resources << /Font << /F1 ${fonte} 0 R >> >> >>`,
      `<< /Length ${c.length} >>
stream
${c}
endstream`,
    ]),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const deslocs: number[] = []
  objs.forEach((o, i) => {
    deslocs.push(pdf.length)
    pdf += `${i + 1} 0 obj
${o}
endobj
`
  })
  const xref = pdf.length
  pdf += `xref
0 ${objs.length + 1}
0000000000 65535 f 
`
  pdf += deslocs.map((d) => `${String(d).padStart(10, '0')} 00000 n 
`).join('')
  pdf += `trailer
<< /Size ${objs.length + 1} /Root 1 0 R >>
startxref
${xref}
%%EOF
`
  return new Uint8Array(Buffer.from(pdf, 'latin1'))
}

const texto_pagina = (t: string) => `BT /F1 12 Tf 50 700 Td (${t}) Tj ET`

async function erro_de(p: Promise<unknown>): Promise<ErroOperacional> {
  try {
    await p
  } catch (e) {
    expect(e).toBeInstanceOf(ErroOperacional)
    return e as ErroOperacional
  }
  throw new Error('não lançou erro')
}

describe('normalizar', () => {
  it('troca_crlf_junta_espacos_e_reduz_quebras', () => {
    expect(normalizar('a  b\t c\r\nd\n\n\n\ne\r\r\rf  ')).toBe('a b c\nd\n\ne\n\nf')
  })
})

describe('extrair_paginas · recusas', () => {
  it('docx_da_422_com_sugestao', async () => {
    const e = await erro_de(extrair_paginas('a.docx', bytes('x')))
    expect(e.status).toBe(422)
    expect(e.mensagem).toMatch(/docx|suportad/i)
    expect(e.sugestao.length).toBeGreaterThan(0)
  })

  it('pdf_sem_texto_da_422', async () => {
    const pdf = montar_pdf('100 100 200 200 re f')
    const e = await erro_de(extrair_paginas('imagem.pdf', pdf))
    expect(e.status).toBe(422)
    expect(e.mensagem).toMatch(/sem texto selecionável/i)
  })

  it('pdf_invalido_da_422', async () => {
    const e = await erro_de(extrair_paginas('x.pdf', bytes('isto não é um pdf')))
    expect(e.status).toBe(422)
  })
})

describe('dividir_em_partes', () => {
  it('divisao_deterministica_10_paragrafos_de_1000_com_4_min', () => {
    const texto = Array.from({ length: 10 }, (_, i) => String(i).repeat(1000)).join('\n\n')
    const partes = dividir_em_partes(texto, 4) // limite 4 × 60 × 10 = 2.400
    expect(partes).toHaveLength(5)
    for (const p of partes) expect(p.split('\n\n')).toHaveLength(2)
    expect(partes.join('\n\n')).toBe(texto)
  })

  it('paragrafo_maior_que_o_limite_vira_parte_sozinho', () => {
    const grande = 'x'.repeat(5000)
    const partes = dividir_em_partes(`curto\n\n${grande}\n\ncurto2`, 3)
    expect(partes).toEqual(['curto', grande, 'curto2'])
  })

  it('texto_vazio_nao_gera_partes', () => {
    expect(dividir_em_partes('', 3)).toEqual([])
  })
})

// episodios-e-documento · 4.9 · D9 · spec documento-historia, "Divisão do documento em episódios".
describe('dividir_em_partes · Última parte curta juntada', () => {
  const par = (c: string, n: number) => c.repeat(n)

  it('alvo 5: 3 parágrafos de 1.400 e um final de 500 → 2 partes, a 2ª com o final', () => {
    const final = par('d', 500)
    const texto = [par('a', 1400), par('b', 1400), par('c', 1400), final].join('\n\n')
    const partes = dividir_em_partes(texto, 5) // limite 3.000; curta < 2.400; junta se ≤ 3.600
    expect(partes).toHaveLength(2)
    expect(partes[1].split('\n\n')).toEqual([par('c', 1400), final])
    expect(partes.join('\n\n')).toBe(texto)
  })

  it('não junta quando a soma passa de (alvo + 1) × 600', () => {
    const texto = [par('a', 1400), par('b', 1400), par('c', 3200), par('d', 500)].join('\n\n')
    expect(dividir_em_partes(texto, 5)).toHaveLength(3)
  })

  it('não junta quando a última parte já tem (alvo − 1) × 600 ou mais', () => {
    const texto = [par('a', 2900), par('b', 2400)].join('\n\n')
    expect(dividir_em_partes(texto, 5)).toHaveLength(2)
  })
})

// 4.9 · D9 · spec documento-historia, "Blocos do documento".
describe('dividir_em_blocos', () => {
  it('Trecho em blocos: 4 parágrafos de 400 → 2 blocos de 2 parágrafos', () => {
    const trecho = ['a', 'b', 'c', 'd'].map((c) => c.repeat(400)).join('\n\n')
    const blocos = dividir_em_blocos(trecho)
    expect(blocos).toHaveLength(2)
    for (const b of blocos) expect(b.split('\n\n')).toHaveLength(2)
    expect(blocos.join('\n\n')).toBe(trecho)
  })

  // Página de PDF sem linha em branco entre parágrafos: o trecho inteiro é um "parágrafo" só e virava
  // um bloco de 3.800 caracteres, impossível de narrar dentro do teto de cenas.
  it('parágrafo maior que 900 é cortado entre frases, sem perder texto', () => {
    const frase = 'No princípio Deus criou os céus e a terra, e a terra era sem forma e vazia. '
    const grande = frase.repeat(50).trim()
    const blocos = dividir_em_blocos(grande)
    expect(blocos.length).toBeGreaterThan(1)
    for (const b of blocos) {
      expect(b.length).toBeLessThanOrEqual(900)
      expect(b.endsWith('.')).toBe(true)
    }
    expect(blocos.join(' ')).toBe(grande)
  })

  it('frase maior que 900 (sem pontuação) é cortada entre palavras', () => {
    const grande = Array.from({ length: 400 }, (_, i) => `palavra${i}`).join(' ')
    const blocos = dividir_em_blocos(grande)
    for (const b of blocos) expect(b.length).toBeLessThanOrEqual(900)
    expect(blocos.join(' ')).toBe(grande)
  })

  it('parágrafos curtos continuam agrupados como antes', () => {
    expect(dividir_em_blocos('curto\n\nmeio\n\nfim')).toEqual(['curto\n\nmeio\n\nfim'])
  })

  it('trecho vazio não gera blocos', () => {
    expect(dividir_em_blocos('')).toEqual([])
  })
})

// episodios-e-documento · 7.2: a 15 car/s (ritmo da fala) o episódio passava do limite de minutos;
// a divisão usa 10 car/s para sobrar tempo às cenas sem fala.
describe('dividir_em_partes · folga', () => {
  it('limite de 1 min é 600 caracteres', () => {
    const texto = ['a'.repeat(350), 'b'.repeat(350)].join('\n\n')
    expect(dividir_em_partes(texto, 1)).toHaveLength(2)
  })
})

// documento-por-paginas · 1.2 · spec documento-historia: numeração, recorte e documento recusado.
describe('extrair_paginas', () => {
  it('pdf de 3 páginas → 3 textos, rótulos null', async () => {
    const pdf = montar_pdf(['um', 'dois', 'tres'].map(texto_pagina))
    const pags = await extrair_paginas('a.pdf', pdf)
    expect(pags.map((p) => p.texto)).toEqual(['um', 'dois', 'tres'])
    expect(pags.map((p) => p.numero)).toEqual([1, 2, 3])
    expect(pags.every((p) => p.rotulo === null)).toBe(true)
  })

  it('.md vira 1 página sem rótulo', async () => {
    const pags = await extrair_paginas('a.md', bytes('# oi'))
    expect(pags).toEqual([{ numero: 1, rotulo: null, texto: '# oi' }])
  })

  it('rótulos do PDF aparecem (i, ii, 1, 2...)', async () => {
    const pags = await extrair_paginas('a.pdf', pdf_com_rotulos())
    expect(pags.map((p) => p.rotulo)).toEqual(['i', 'ii', '1', '2', '3'])
  })

  it('documento acima de LIMITE_DOCUMENTO da 422 com sugestão', async () => {
    const e = await erro_de(extrair_paginas('a.txt', bytes('a'.repeat(LIMITE_DOCUMENTO + 1))))
    expect(e.status).toBe(422)
    expect(e.sugestao.length).toBeGreaterThan(0)
  })
})

function pdf_com_rotulos(): Uint8Array {
  const conteudos = ['p1', 'p2', 'p3', 'p4', 'p5'].map(texto_pagina)
  return montar_pdf(conteudos, '<< /Nums [0 << /S /r >> 2 << /S /D >>] >>')
}

describe('resolver_intervalo', () => {
  const com_rotulos = async () => extrair_paginas('a.pdf', pdf_com_rotulos())
  const sem_rotulos = async () =>
    extrair_paginas('a.pdf', montar_pdf(['a', 'b', 'c', 'd', 'e'].map(texto_pagina)))

  it('sem início e fim → todas', async () => {
    expect(resolver_intervalo(await sem_rotulos())).toEqual({ inicio: 1, fim: 5 })
  })

  it('com rótulos "1".."3" → posições 3..5', async () => {
    expect(resolver_intervalo(await com_rotulos(), '1', '3')).toEqual({ inicio: 3, fim: 5 })
  })

  it('sem rótulos "2".."4" → 2..4', async () => {
    expect(resolver_intervalo(await sem_rotulos(), '2', '4')).toEqual({ inicio: 2, fim: 4 })
  })

  it('fim inexistente cita 5 páginas e a numeração', async () => {
    const pags = await sem_rotulos()
    expect(() => resolver_intervalo(pags, '1', '9')).toThrow(/5 páginas.*posição no arquivo/s)
    expect(() => resolver_intervalo(pags, '1', '9')).toThrow(ErroOperacional)
  })

  it('início depois do fim dá erro', async () => {
    const pags = await sem_rotulos()
    expect(() => resolver_intervalo(pags, '4', '2')).toThrow(/5 páginas/)
  })

  it('rótulo inexistente cita "numeração do PDF"', async () => {
    const pags = await com_rotulos()
    expect(() => resolver_intervalo(pags, 'x', '3')).toThrow(/5 páginas.*numeração do PDF/s)
  })

  it('.md com início 2 dá erro', async () => {
    const pags = await extrair_paginas('a.md', bytes('oi'))
    expect(() => resolver_intervalo(pags, '2', '2')).toThrow(/1 página/)
    expect(resolver_intervalo(pags, '1', '1')).toEqual({ inicio: 1, fim: 1 })
  })
})

describe('recortar', () => {
  const pag = (numero: number, texto: string) => ({ numero, rotulo: null, texto })

  it('junta os textos do intervalo com linha em branco', () => {
    const pags = [pag(1, 'a'), pag(2, 'b'), pag(3, 'c')]
    expect(recortar(pags, { inicio: 2, fim: 3 })).toBe('b\n\nc')
  })

  it('recorte de 3 × 25.000 com limite 50.000 dá erro citando 75.000 e 3 páginas', () => {
    const pags = [1, 2, 3].map((n) => pag(n, 'x'.repeat(25000)))
    let erro: unknown
    try {
      recortar(pags, { inicio: 1, fim: 3 }, 50000)
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toMatch(/7500\d/)
    expect((erro as ErroOperacional).mensagem).toMatch(/3 páginas/)
  })
})

// documento-por-paginas · 1.3 · D6 · spec documento-historia, "Divisão do documento em episódios".
describe('dividir_paginas_em_partes', () => {
  const par = (c: string, n: number) => c.repeat(n)
  const pagina = (numero: number, texto: string) => ({ numero, rotulo: null, texto })

  it('última parte curta juntada, com as páginas da parte', () => {
    const final = par('d', 500)
    const paginas = [
      pagina(1, [par('a', 1400), par('b', 1400)].join('\n\n')),
      pagina(2, [par('c', 1400), final].join('\n\n')),
    ]
    const partes = dividir_paginas_em_partes(paginas, 5)
    expect(partes).toHaveLength(2)
    expect(partes[1].texto.split('\n\n')).toEqual([par('c', 1400), final])
    expect(partes[1]).toMatchObject({ pagina_inicio: 2, pagina_fim: 2 })
  })

  it('divisão determinística: 10 parágrafos de 1.000 com 4 min dão 5 partes', () => {
    const paginas = Array.from({ length: 5 }, (_, i) =>
      pagina(i + 1, [String(2 * i).repeat(1000), String(2 * i + 1).repeat(1000)].join('\n\n')))
    const partes = dividir_paginas_em_partes(paginas, 4)
    expect(partes).toHaveLength(5)
    expect(partes.map((p) => p.pagina_inicio)).toEqual([1, 2, 3, 4, 5])
    expect(dividir_paginas_em_partes(paginas, 4)).toEqual(partes)
  })

  it('páginas de cada parte: páginas 10 a 13, sem buracos entre partes consecutivas', () => {
    const paginas = [10, 11, 12, 13].map((n) =>
      pagina(n, [par('a', 1400), par('b', 1400)].join('\n\n')))
    const partes = dividir_paginas_em_partes(paginas, 5)
    expect(partes.length).toBeGreaterThanOrEqual(2)
    expect(partes[0].pagina_inicio).toBe(10)
    expect(partes[partes.length - 1].pagina_fim).toBe(13)
    for (const p of partes) expect(p.pagina_fim).toBeGreaterThanOrEqual(p.pagina_inicio)
    for (let i = 1; i < partes.length; i++) {
      expect(partes[i].pagina_inicio - partes[i - 1].pagina_fim).toBeGreaterThanOrEqual(0)
      expect(partes[i].pagina_inicio - partes[i - 1].pagina_fim).toBeLessThanOrEqual(1)
    }
  })
})
