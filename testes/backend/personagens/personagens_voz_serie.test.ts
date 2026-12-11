// vozes-automaticas · 1.4 (D8) · Escolha manual da voz de outra série é recusada (spec voz-local-voxcpm
// "Escolha manual em outra série recusada").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { atualizar_voz_personagem, criar_personagem, editar_personagem, obter_personagem } from '../../../backend/personagens/personagens'
import { criar_vozes_locais, type VozesLocais } from '../../../backend/voz/vozes_locais'

let tmp: BancoTemporario
let vozes: VozesLocais
let a: string
let b: string

beforeEach(() => {
  tmp = banco_temporario()
  vozes = criar_vozes_locais({ banco: tmp.banco, workspace: mkdtempSync(path.join(tmpdir(), 'gangoy-voz-serie-')), ffprobe: async () => 10, ffmpeg: async () => {} })
  a = projeto_de_teste(tmp.banco)
  b = projeto_de_teste(tmp.banco)
})
afterEach(() => tmp.fechar())

const ficha = (projeto: string, nome: string, voz: string | null = null) =>
  criar_personagem(tmp.banco, projeto, { nome, descricao_visual: nome, genero: 'feminino', faixa_etaria: 'adulto', voz })

describe('voz de outra série', () => {
  it('atualizar a voz com a voz da série A num personagem da série B dá erro em pt-BR e não muda nada', () => {
    const da_a = vozes.criar_desenhada({ nome: 'Ana · A', descricao: 'voz da A', semente: 1, projeto_id: a })
    const p = ficha(b, 'Bia', 'voxcpm/outra')
    expect(() => atualizar_voz_personagem(tmp.banco, b, p.id, da_a.voz_id)).toThrow(ErroOperacional)
    expect(() => atualizar_voz_personagem(tmp.banco, b, p.id, da_a.voz_id)).toThrow(/outra série/)
    expect(obter_personagem(tmp.banco, b, p.id)!.voz).toBe('voxcpm/outra')
  })

  it('editar a voz pelo PATCH também recusa; criar já com a voz da outra série também', () => {
    const da_a = vozes.criar_desenhada({ nome: 'Ana · A', descricao: 'voz da A', semente: 1, projeto_id: a })
    const p = ficha(b, 'Bia', 'voxcpm/outra')
    expect(() => editar_personagem(tmp.banco, p.id, { voz: da_a.voz_id })).toThrow(/outra série/)
    expect(obter_personagem(tmp.banco, b, p.id)!.voz).toBe('voxcpm/outra')
    expect(() => ficha(b, 'Cris', da_a.voz_id)).toThrow(/outra série/)
  })

  it('a voz da própria série e as vozes gerais são aceitas', () => {
    const da_a = vozes.criar_desenhada({ nome: 'Ana · A', descricao: 'voz da A', semente: 1, projeto_id: a })
    const geral = vozes.criar_desenhada({ nome: 'Geral', descricao: 'voz geral', semente: 2 })
    const p = ficha(a, 'Ana')
    expect(atualizar_voz_personagem(tmp.banco, a, p.id, da_a.voz_id)!.voz).toBe(da_a.voz_id)
    const q = ficha(b, 'Bia')
    expect(atualizar_voz_personagem(tmp.banco, b, q.id, geral.voz_id)!.voz).toBe(geral.voz_id)
  })
})
