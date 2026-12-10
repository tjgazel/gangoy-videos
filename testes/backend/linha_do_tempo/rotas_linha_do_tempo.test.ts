// narracao-primeiro · 4.5 · Rotas da linha do tempo: POST/GET/PATCH `.../episodios/:n/linha-do-tempo`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criar_ambiente, criar_projeto_com_cenas, type Ambiente, type CenaFalsa } from '../../apoio/projeto_com_narracao'
import { esquema_resposta_linha_do_tempo } from '../../../compartilhado/contratos/linha_do_tempo'

let amb: Ambiente
beforeEach(async () => { amb = await criar_ambiente() })
afterEach(async () => { await amb.parar() })

const P = (...t: string[]) => t.map((texto, i) => ({ texto, inicio: i * 0.8, fim: i * 0.8 + 0.7 }))
const completa = (n: number): CenaFalsa => ({ fala: `Fala ${n}.`, audio_s: 2, palavras: P('Fala', `${n}.`), imagem: true })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const corpo_de = (r: Response): Promise<any> => r.json()

const url = (id: string, n = 1) => `${amb.base}/api/projetos/${encodeURIComponent(id)}/episodios/${n}/linha-do-tempo`
const json = (metodo: string, corpo?: unknown): RequestInit => ({
  method: metodo,
  headers: { 'Content-Type': 'application/json' },
  body: corpo === undefined ? undefined : JSON.stringify(corpo),
})

describe('narracao-primeiro 4.5 — rotas da linha do tempo', () => {
  it('POST monta e GET devolve a mesma linha do tempo (versao 1, não desatualizada)', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    expect((await fetch(url(p.id))).status).toBe(404)
    const post = await fetch(url(p.id), json('POST'))
    expect(post.status).toBe(200)
    const montada = await corpo_de(post)
    const get = await fetch(url(p.id))
    expect(get.status).toBe(200)
    const lida = await corpo_de(get)
    expect(lida).toEqual(montada)
    expect(esquema_resposta_linha_do_tempo.safeParse(lida).success).toBe(true)
    expect(lida.linha_do_tempo.versao).toBe(1)
    expect(lida.desatualizada).toBe(false)
    expect(lida.pendencias).toEqual([])
  })

  it('POST com pendências: 422 com erro, sugestao e problemas; nada gravado', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), { fala: 'sem voz', audio_s: null, palavras: null }, { fala: 'sem palavras', audio_s: 2, palavras: null }])
    const res = await fetch(url(p.id), json('POST'))
    expect(res.status).toBe(422)
    const corpo = await corpo_de(res)
    expect(typeof corpo.erro).toBe('string')
    expect(typeof corpo.sugestao).toBe('string')
    expect(corpo.problemas.map((x: { numero: number }) => x.numero)).toEqual([2, 3])
    expect((await fetch(url(p.id))).status).toBe(404)
  })

  it('PATCH de 3 s dá 422 e não muda a linha guardada; PATCH válido muda', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    const montada = await corpo_de(await fetch(url(p.id), json('POST')))
    const cenas = montada.linha_do_tempo.trilhas.find((t: { tipo: string }) => t.tipo === 'cenas').itens
    const par = { cena_a: cenas[0].cena_id, cena_b: cenas[1].cena_id }
    const ruim = await fetch(url(p.id), json('PATCH', { cortes: [{ ...par, deslocamento_s: 3 }] }))
    expect(ruim.status).toBe(422)
    expect(typeof (await corpo_de(ruim)).erro).toBe('string')
    expect(await corpo_de(await fetch(url(p.id)))).toEqual(montada)
    const bom = await fetch(url(p.id), json('PATCH', { cortes: [{ ...par, deslocamento_s: -0.7 }], estilo_legenda: { max_palavras: 3 } }))
    expect(bom.status).toBe(200)
    const novo = await corpo_de(bom)
    expect(novo.ajustes.cortes).toHaveLength(1)
    expect(novo.linha_do_tempo.estilo_legenda.max_palavras).toBe(3)
    expect(await corpo_de(await fetch(url(p.id)))).toEqual(novo)
  })

  it('PATCH com campo desconhecido dá 422', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1)])
    await fetch(url(p.id), json('POST'))
    expect((await fetch(url(p.id), json('PATCH', { qualquer: 1 }))).status).toBe(422)
  })

  it('404 em pt-BR para projeto ou episódio inexistente (GET, POST e PATCH)', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1)])
    for (const metodo of ['GET', 'POST', 'PATCH']) {
      const corpo = metodo === 'PATCH' ? {} : undefined
      const a = await fetch(url('nao-existe'), json(metodo, corpo))
      expect(a.status, `${metodo} projeto`).toBe(404)
      expect(typeof (await corpo_de(a)).erro).toBe('string')
      const b = await fetch(url(p.id, 7), json(metodo, corpo))
      expect(b.status, `${metodo} episódio`).toBe(404)
    }
  })

  it('GET marca desatualizada depois de ressintetizar uma cena', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    await fetch(url(p.id), json('POST'))
    amb.inst.banco.prepare('UPDATE cenas SET assinatura_voz = ? WHERE projeto_id = ? AND ordem = 2').run('nova', p.id)
    const lida = await corpo_de(await fetch(url(p.id)))
    expect(lida.desatualizada).toBe(true)
    expect(lida.pendencias).toHaveLength(1)
  })
})
