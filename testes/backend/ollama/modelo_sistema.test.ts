// modelo-padrao · 1.1 · Função única do modelo de IA do sistema (D1, D5, D6).
import { afterEach, describe, expect, it } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos'
import {
  gravar_modelo_do_sistema,
  ler_modelo_do_sistema,
  modelo_do_sistema,
  montar_lista_modelos,
} from '../../../backend/ollama/modelo_sistema'

const GB = 1024 ** 3
let tmp: BancoTemporario | null = null
afterEach(() => { tmp?.fechar(); tmp = null })

describe('modelo_do_sistema', () => {
  it('sem valor gravado lança a mensagem e a sugestão da spec', () => {
    tmp = banco_temporario()
    tmp.banco.exec("DELETE FROM config WHERE chave = 'ollama_modelo'")
    expect(ler_modelo_do_sistema(tmp.banco)).toBeNull()
    let erro: unknown
    try { modelo_do_sistema(tmp.banco) } catch (e) { erro = e }
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toBe('Nenhum modelo de IA foi escolhido.')
    expect((erro as ErroOperacional).sugestao).toBe('Escolha o modelo de IA em Sistema.')
    expect((erro as ErroOperacional).mensagem).toBe(MSG_SEM_MODELO_IA)
    expect((erro as ErroOperacional).sugestao).toBe(SUGESTAO_SEM_MODELO_IA)
  })

  it('grava, lê e devolve o modelo gravado', () => {
    tmp = banco_temporario()
    tmp.banco.exec("DELETE FROM config WHERE chave = 'ollama_modelo'")
    gravar_modelo_do_sistema(tmp.banco, 'modelo-a')
    expect(ler_modelo_do_sistema(tmp.banco)).toBe('modelo-a')
    expect(modelo_do_sistema(tmp.banco)).toBe('modelo-a')
    gravar_modelo_do_sistema(tmp.banco, 'modelo-b')
    expect(modelo_do_sistema(tmp.banco)).toBe('modelo-b')
  })
})

describe('montar_lista_modelos', () => {
  const m = (nome: string, gb: number | null, visao = true) => ({
    nome, tamanho_bytes: gb === null ? null : gb * GB, visao,
  })

  it('só modelos com visão, em ordem alfabética', () => {
    const r = montar_lista_modelos([m('zeta', 6), m('alfa', 6), m('texto', 2, false)], 16, null)
    expect(r.modelos.map((x) => x.nome)).toEqual(['alfa', 'zeta'])
  })

  it('cabe_na_vram com folga de 1,5 GB e sugestão = menor que cabe', () => {
    const r = montar_lista_modelos([m('grande', 20), m('medio', 9), m('pequeno', 6), m('limite', 14.5)], 16, null)
    const cabe = Object.fromEntries(r.modelos.map((x) => [x.nome, x.cabe_na_vram]))
    expect(cabe).toEqual({ grande: false, medio: true, pequeno: true, limite: true })
    expect(r.sugerido).toBe('pequeno')
    expect(r.vram_total_gb).toBe(16)
  })

  it('nenhum cabe: sugerido nulo', () => {
    expect(montar_lista_modelos([m('grande', 20)], 16, null).sugerido).toBeNull()
  })

  it('sem placa: cabe_na_vram nulo e sugerido = menor modelo', () => {
    const r = montar_lista_modelos([m('b', 9), m('a', 6)], null, null)
    expect(r.modelos.every((x) => x.cabe_na_vram === null)).toBe(true)
    expect(r.sugerido).toBe('a')
    expect(r.vram_total_gb).toBeNull()
  })

  it('sem tamanho: cabe_na_vram nulo', () => {
    expect(montar_lista_modelos([m('a', null)], 16, null).modelos[0].cabe_na_vram).toBeNull()
  })

  it('escolhido instalado, escolhido que saiu e escolhido nulo', () => {
    const lista = [m('a', 6)]
    expect(montar_lista_modelos(lista, 16, 'a')).toMatchObject({ escolhido: 'a', escolhido_instalado: true })
    expect(montar_lista_modelos(lista, 16, 'sumiu')).toMatchObject({ escolhido: 'sumiu', escolhido_instalado: false })
    expect(montar_lista_modelos(lista, 16, null)).toMatchObject({ escolhido: null, escolhido_instalado: false })
  })

  it('lista vazia: sugerido nulo', () => {
    expect(montar_lista_modelos([], 16, null)).toMatchObject({ modelos: [], sugerido: null })
  })
})
