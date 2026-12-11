// resumo-fiel-documento · 2.1 · D2/D4/D10 · Fatos do documento: marcação por nível, regravação que
// preserva travados, estimativa, juntar e salvar a lista.
import { afterEach, describe, expect, it } from 'vitest'
import {
  dividir_fatos_em_episodios,
  estimar,
  FATOS_POR_BLOCO,
  gravar_fatos,
  juntar_fatos,
  listar_fatos,
  marcar_pelo_nivel,
  paginas_dos_fatos,
  salvar_lista,
  SEGUNDOS_POR_FATO,
  texto_das_paginas,
} from '../../../backend/documento/fatos_documento'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { definir_duracao_formato } from '../../apoio/formato_padrao'

let tmp: BancoTemporario | null = null
afterEach(() => { tmp?.fechar(); tmp = null })

type Imp = 'essencial' | 'relevante' | 'detalhe'
const novo = (texto: string, importancia: Imp, pagina = 1, personagens: string[] = []) => ({ texto, pagina, importancia, personagens })

function preparar() {
  tmp = banco_temporario()
  const id = projeto_de_teste(tmp.banco)
  return { banco: tmp.banco, id }
}

function nove_fatos() {
  return [
    novo('e1', 'essencial'), novo('r1', 'relevante'), novo('d1', 'detalhe'),
    novo('e2', 'essencial'), novo('r2', 'relevante'), novo('d2', 'detalhe'),
    novo('r3', 'relevante'), novo('d3', 'detalhe'), novo('d4', 'detalhe'),
  ]
}

function travar(banco: ReturnType<typeof preparar>['banco'], projeto_id: string, ids: string[], episodio = 1) {
  for (const id of ids) banco.prepare('UPDATE fatos_documento SET episodio = ? WHERE id = ?').run(episodio, id)
  banco
    .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, episodio) VALUES (?, ?, 1, 'd', 's', 1, ?)")
    .run(crypto.randomUUID(), projeto_id, episodio)
}

function status_de(fn: () => unknown): number | null {
  try { fn() } catch (e) { return e instanceof ErroOperacional ? e.status : -1 }
  return null
}

describe('fatos_documento', () => {
  it('marca pelos três níveis', () => {
    const { banco, id } = preparar()
    gravar_fatos(banco, id, nove_fatos())
    const marcados = () => listar_fatos(banco, id).filter((f) => f.selecionado).length
    marcar_pelo_nivel(banco, id, 'essencial')
    expect(marcados()).toBe(2)
    marcar_pelo_nivel(banco, id, 'equilibrado')
    expect(marcados()).toBe(5)
    marcar_pelo_nivel(banco, id, 'detalhado')
    expect(marcados()).toBe(9)
  })

  it('gravar_fatos usa o nível do projeto (equilibrado por padrão)', () => {
    const { banco, id } = preparar()
    gravar_fatos(banco, id, nove_fatos())
    const fatos = listar_fatos(banco, id)
    expect(fatos.map((f) => f.ordem)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(fatos.filter((f) => f.selecionado).length).toBe(5)
    expect(fatos.every((f) => !f.travado && f.episodio === null)).toBe(true)
  })

  it('gravar_fatos preserva os travados e substitui os demais', () => {
    const { banco, id } = preparar()
    gravar_fatos(banco, id, [novo('a', 'detalhe', 1, ['Ana']), novo('b', 'essencial'), novo('c', 'relevante')])
    const [a, b] = listar_fatos(banco, id)
    travar(banco, id, [a.id, b.id])
    gravar_fatos(banco, id, [novo('x', 'essencial'), novo('y', 'detalhe')])
    const fatos = listar_fatos(banco, id)
    expect(fatos.map((f) => f.texto)).toEqual(['a', 'b', 'x', 'y'])
    expect(fatos.map((f) => f.ordem)).toEqual([1, 2, 3, 4])
    expect(fatos[0]).toMatchObject({ id: a.id, travado: true, selecionado: false, personagens: ['Ana'], episodio: 1 })
    expect(fatos[2].travado).toBe(false)
  })

  it('estima minutos e episódios (exemplo da spec)', () => {
    const { banco, id } = preparar()
    definir_duracao_formato(banco, id, 5)
    gravar_fatos(banco, id, Array.from({ length: 30 }, (_, i) => novo(`f${i}`, 'essencial')))
    expect(SEGUNDOS_POR_FATO).toBe(25)
    expect(estimar(banco, id)).toEqual({ fatos: 30, minutos: 12.5, episodios: 3, fatos_por_episodio: 12 })
  })

  it('a estimativa segue forma.duracao_min do formato da série', () => {
    const { banco, id } = preparar()
    definir_duracao_formato(banco, id, 8)
    gravar_fatos(banco, id, Array.from({ length: 30 }, (_, i) => novo(`f${i}`, 'essencial')))
    expect(estimar(banco, id)).toEqual({ fatos: 30, minutos: 12.5, episodios: 2, fatos_por_episodio: 19 })
  })

  it('estimativa sem fatos dá zero episódios', () => {
    const { banco, id } = preparar()
    expect(estimar(banco, id)).toMatchObject({ fatos: 0, minutos: 0, episodios: 0 })
  })

  it('junta dois fatos vizinhos', () => {
    const { banco, id } = preparar()
    gravar_fatos(banco, id, [
      novo('um', 'detalhe', 3), novo('dois', 'relevante', 4, ['Ana']), novo('três', 'essencial', 5, ['Ana', 'Bia']), novo('quatro', 'detalhe', 6),
    ])
    const antes = listar_fatos(banco, id)
    juntar_fatos(banco, id, antes[2].id, antes[1].id)
    const depois = listar_fatos(banco, id)
    expect(depois).toHaveLength(3)
    expect(depois[1]).toMatchObject({ texto: 'dois três', pagina: 4, importancia: 'essencial', personagens: ['Ana', 'Bia'], selecionado: true })
    expect(depois.map((f) => f.ordem)).toEqual([1, 2, 3])
    expect(depois.map((f) => f.texto)).toEqual(['um', 'dois três', 'quatro'])
  })

  it('recusa juntar fato travado (409) ou não vizinhos (400)', () => {
    const { banco, id } = preparar()
    gravar_fatos(banco, id, [novo('a', 'essencial'), novo('b', 'essencial'), novo('c', 'essencial')])
    const fatos = listar_fatos(banco, id)
    expect(status_de(() => juntar_fatos(banco, id, fatos[0].id, fatos[2].id))).toBe(400)
    expect(status_de(() => juntar_fatos(banco, id, fatos[0].id, 'nao-existe'))).toBe(400)
    travar(banco, id, [fatos[0].id])
    expect(status_de(() => juntar_fatos(banco, id, fatos[0].id, fatos[1].id))).toBe(409)
    expect(listar_fatos(banco, id)).toHaveLength(3)
  })

  it('salvar_lista recusa desmarcar fato travado (409) e nada muda', () => {
    const { banco, id } = preparar()
    gravar_fatos(banco, id, [novo('a', 'essencial'), novo('b', 'essencial'), novo('c', 'detalhe')])
    const fatos = listar_fatos(banco, id)
    travar(banco, id, [fatos[0].id])
    const itens = [
      { id: fatos[0].id, selecionado: false },
      { id: fatos[2].id, selecionado: true },
      { id: fatos[1].id, selecionado: true },
    ]
    expect(status_de(() => salvar_lista(banco, id, itens))).toBe(409)
    expect(listar_fatos(banco, id)).toEqual(fatos.map((f, i) => (i === 0 ? { ...f, travado: true, episodio: 1 } : f)))
  })

  it('salvar_lista recusa id faltando (400) e grava ordem e seleção quando válida', () => {
    const { banco, id } = preparar()
    gravar_fatos(banco, id, [novo('a', 'essencial'), novo('b', 'essencial'), novo('c', 'detalhe')])
    const fatos = listar_fatos(banco, id)
    expect(status_de(() => salvar_lista(banco, id, [{ id: fatos[0].id, selecionado: true }]))).toBe(400)
    salvar_lista(banco, id, [
      { id: fatos[2].id, selecionado: true },
      { id: fatos[0].id, selecionado: false },
      { id: fatos[1].id, selecionado: true },
    ])
    const depois = listar_fatos(banco, id)
    expect(depois.map((f) => [f.texto, f.ordem, f.selecionado])).toEqual([['c', 1, true], ['a', 2, false], ['b', 3, true]])
  })
})

// resumo-fiel-documento · 3.1 · Divisão pura dos fatos em episódios e blocos, texto e páginas.
describe('divisão dos fatos (funções puras)', () => {
  const fatos = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

  it('14 fatos com 12 por episódio → 2 episódios (3 blocos de 4; 1 bloco de 2)', () => {
    const r = dividir_fatos_em_episodios(fatos(14), 12)
    expect(FATOS_POR_BLOCO).toBe(4)
    expect(r).toHaveLength(2)
    expect(r[0]).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]])
    expect(r[1]).toEqual([[13, 14]])
  })

  it('lista vazia → []', () => {
    expect(dividir_fatos_em_episodios([], 12)).toEqual([])
  })

  it('4 fatos com 12 por episódio → 1 episódio de 1 bloco', () => {
    expect(dividir_fatos_em_episodios(fatos(4), 12)).toEqual([[[1, 2, 3, 4]]])
  })

  it('fatos_por_episodio < 1 vale como 1', () => {
    expect(dividir_fatos_em_episodios(fatos(2), 0)).toEqual([[[1]], [[2]]])
  })

  it('texto_das_paginas junta só o intervalo, na ordem, com linha em branco', () => {
    const paginas = [3, 4, 5].map((numero) => ({ numero, rotulo: null, texto: `p${numero}` }))
    expect(texto_das_paginas(paginas, 4, 5)).toBe('p4\n\np5')
  })

  it('paginas_dos_fatos devolve menor e maior página, ou null', () => {
    expect(paginas_dos_fatos([{ pagina: 5 }, { pagina: 3 }, { pagina: 4 }])).toEqual({ inicio: 3, fim: 5 })
    expect(paginas_dos_fatos([])).toBeNull()
  })
})
