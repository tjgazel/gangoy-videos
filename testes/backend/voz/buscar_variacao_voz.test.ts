// vozes-automaticas · 3.2 · Busca da variação aprovada (design D4, D7; spec "Busca da variação aprovada").
import { describe, expect, it } from 'vitest'
import { buscar_variacao_voz, semente_da_tentativa, type DepsBuscaVoz, type PedidoBuscaVoz } from '../../../backend/voz/buscar_variacao_voz'
import { FRASE_NEUTRA, LIMITES_CHECAGEM_VOZ, type ChecagemVoz, type ItemChecagem } from '../../../compartilhado/contratos/checagem_voz'

const ok: ItemChecagem = { estado: 'ok', valor: null, motivo: null }
function checagem(estado: ChecagemVoz['estado'], altura: ItemChecagem = ok, motivo: string | null = null): ChecagemVoz {
  const item = estado === 'alerta' && altura === ok ? { estado: 'alerta' as const, valor: null, motivo: motivo ?? 'Clareza baixa.' } : ok
  return { estado, itens: { idioma: ok, clareza: item, altura, semelhanca: { ...ok, parecida_com: null } } }
}
const grave: ItemChecagem = { estado: 'alerta', valor: 120, motivo: 'Voz grave demais: 120 Hz.' }
const aguda: ItemChecagem = { estado: 'alerta', valor: 500, motivo: 'Voz aguda demais: 500 Hz.' }

const pedido: PedidoBuscaVoz = {
  chave_semente: 'p1', descricao: 'A Brazilian boy', idioma: 'pt', genero: 'masculino', faixa_etaria: 'crianca',
  projeto_id: 'proj', pasta: '/tmp/vozes_auto',
}

function montar(resultados: ChecagemVoz[]) {
  const sinteses: { descricao: string; semente: number; texto: string; saida: string }[] = []
  const progresso: { n: number; total: number }[] = []
  const deps: DepsBuscaVoz = {
    sintetizar: async (p) => { sinteses.push(p) },
    checar: async () => resultados[sinteses.length - 1] ?? checagem('alerta'),
    reportar: (n, total) => { progresso.push({ n, total }) },
  }
  return { deps, sinteses, progresso }
}

describe('semente_da_tentativa', () => {
  it('é determinística, distinta por tentativa e inteira não negativa', () => {
    expect(semente_da_tentativa('p1', 0)).toBe(semente_da_tentativa('p1', 0))
    expect(semente_da_tentativa('p1', 0)).not.toBe(semente_da_tentativa('p1', 1))
    expect(semente_da_tentativa('p1', 0)).not.toBe(semente_da_tentativa('p2', 0))
    for (let i = 0; i < 8; i++) expect(Number.isSafeInteger(semente_da_tentativa('p1', i))).toBe(true)
  })
})

describe('buscar_variacao_voz', () => {
  it('Terceira tentativa aprovada: para na terceira, com a descrição e a semente dela', async () => {
    const { deps, sinteses, progresso } = montar([checagem('alerta'), checagem('nao_verificada'), checagem('aprovada')])
    const r = await buscar_variacao_voz(deps, pedido)
    expect(sinteses).toHaveLength(3)
    expect(r.aprovada).toMatchObject({ tentativa: 3, descricao: 'A Brazilian boy', semente: semente_da_tentativa('p1', 2) })
    expect(sinteses[2].texto).toBe(FRASE_NEUTRA.pt)
    expect(sinteses[0].saida).toMatch(/vozes_auto.tentativa_1\.wav$/)
    expect(progresso.map((p) => p.n)).toEqual([1, 2, 3])
    expect(progresso[0].total).toBe(LIMITES_CHECAGEM_VOZ.tentativas)
  })

  it('Ajuste por altura: depois de 4 graves, da quinta em diante pede voz mais aguda', async () => {
    const { deps, sinteses } = montar(Array.from({ length: 8 }, () => checagem('alerta', grave)))
    await buscar_variacao_voz(deps, pedido)
    expect(sinteses.slice(0, 4).every((s) => s.descricao === 'A Brazilian boy')).toBe(true)
    for (const s of sinteses.slice(4)) expect(s.descricao).toMatch(/high-pitched/)
  })

  it('Ajuste para voz aguda demais pede mais grave', async () => {
    const { deps, sinteses } = montar(Array.from({ length: 8 }, () => checagem('alerta', aguda)))
    await buscar_variacao_voz(deps, pedido)
    expect(sinteses[4].descricao).toMatch(/lower-pitched/)
  })

  it('sentidos misturados não ajustam', async () => {
    const { deps, sinteses } = montar([grave, aguda, grave, aguda, grave, aguda, grave, aguda].map((a) => checagem('alerta', a)))
    await buscar_variacao_voz(deps, pedido)
    expect(sinteses.every((s) => s.descricao === 'A Brazilian boy')).toBe(true)
  })

  it('as 8 reprovadas: sem voz, com o resumo dos motivos', async () => {
    const { deps, sinteses } = montar(Array.from({ length: 8 }, () => checagem('alerta')))
    const r = await buscar_variacao_voz(deps, pedido)
    expect(sinteses).toHaveLength(8)
    expect(r.aprovada).toBeNull()
    expect(r.tentativas).toBe(8)
    expect(r.motivos).toContain('Clareza baixa.')
  })

  it('abort na segunda tentativa: lança e não faz a terceira', async () => {
    const c = new AbortController()
    const sinteses: number[] = []
    const deps: DepsBuscaVoz = {
      sintetizar: async (p) => { sinteses.push(p.semente); if (sinteses.length === 2) c.abort() },
      checar: async () => checagem('alerta'),
      reportar: () => {},
    }
    await expect(buscar_variacao_voz(deps, pedido, c.signal)).rejects.toThrow()
    expect(sinteses).toHaveLength(2)
  })

  it('falha da síntese vira tentativa perdida (não derruba a busca)', async () => {
    let n = 0
    const deps: DepsBuscaVoz = {
      sintetizar: async () => { n++; if (n === 1) throw new Error('motor caiu') },
      checar: async () => checagem('aprovada'),
      reportar: () => {},
    }
    const r = await buscar_variacao_voz(deps, pedido)
    expect(r.aprovada?.tentativa).toBe(2)
  })
})

describe('buscar_variacao_voz com alvo e timbres a evitar', () => {
  it('repassa faixa_f0 e evitar à checagem e usa a faixa do pedido no ajuste', async () => {
    const pedidos: Parameters<DepsBuscaVoz['checar']>[0][] = []
    const sinteses: { descricao: string }[] = []
    const deps: DepsBuscaVoz = {
      sintetizar: async (p) => { sinteses.push(p) },
      checar: async (p) => { pedidos.push(p); return checagem('alerta', { estado: 'alerta', valor: 160, motivo: 'Voz aguda demais.' }) },
      reportar: () => {},
    }
    const evitar = [{ nome: 'narrador de X', mfcc: [1, 2] }]
    await buscar_variacao_voz(deps, { ...pedido, genero: 'masculino', faixa_etaria: 'adulto', faixa_f0: { min: 101, max: 143 }, evitar })
    expect(pedidos[0].faixa_f0).toEqual({ min: 101, max: 143 })
    expect(pedidos[0].evitar).toBe(evitar)
    expect(sinteses[3].descricao).toBe('A Brazilian boy')
    for (const s of sinteses.slice(4)) expect(s.descricao).toMatch(/lower-pitched/)
  })
})
