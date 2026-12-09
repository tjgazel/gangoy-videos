// vozes-padrao · 1.2 · Semear e restaurar as vozes padrão (spec voz-local-voxcpm "Vozes padrão":
// Primeira inicialização, Apagada não volta sozinha, Chave nova numa versão futura, Restaurar e
// Aviso único; design D1 e D3). Banco em tmpdir, sem VoxCPM2.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { obter_config } from '../../../backend/nucleo/banco'
import { criar_vozes_locais, CHAVE_VOZES_PADRAO_SEMEADAS, type VozesLocais } from '../../../backend/voz/vozes_locais'
import { VOZES_PADRAO, type VozPadrao } from '../../../compartilhado/contratos/vozes_padrao'

let tmp: BancoTemporario
let vozes: VozesLocais

const criar = (lista?: readonly VozPadrao[]) =>
  criar_vozes_locais({
    banco: tmp.banco,
    workspace: mkdtempSync(path.join(tmpdir(), 'gangoy-padrao-')),
    ffprobe: async () => 10,
    ffmpeg: async () => {},
    agora: () => 1_700_000_000_000,
    vozes_padrao: lista,
  })

beforeEach(() => {
  tmp = banco_temporario()
  vozes = criar()
})
afterEach(() => tmp.fechar())

describe('vozes padrão', () => {
  it('a primeira inicialização cadastra as 14, marcadas como padrão, e deixa o aviso pendente', () => {
    expect(vozes.aviso_padrao()).toBe(null)
    expect(vozes.semear_padrao()).toHaveLength(14)
    const lista = vozes.listar()
    expect(lista.map((v) => v.id)).toEqual(VOZES_PADRAO.map((v) => `padrao-${v.chave}`))
    const narradora = vozes.obter('padrao-narrador_f')!
    expect(narradora).toMatchObject({ voz_id: 'voxcpm/padrao-narrador_f', tipo: 'desenhada', padrao: true, genero: 'feminino', faixa_etaria: 'adulto' })
    expect(narradora.semente).toBe(VOZES_PADRAO.find((v) => v.chave === 'narrador_f')!.semente)
    expect(vozes.aviso_padrao()).toBe('pendente')
    expect(JSON.parse(obter_config(tmp.banco, CHAVE_VOZES_PADRAO_SEMEADAS)!)).toHaveLength(14)
  })

  it('uma voz padrão apagada não volta sozinha, e as outras não duplicam', () => {
    vozes.semear_padrao()
    vozes.excluir('padrao-idoso_m2')
    expect(criar().semear_padrao()).toEqual([])
    const ids = vozes.listar().map((v) => v.id)
    expect(ids).toHaveLength(13)
    expect(ids).not.toContain('padrao-idoso_m2')
  })

  it('uma chave nova numa versão futura é a única cadastrada', () => {
    criar(VOZES_PADRAO.slice(0, 13)).semear_padrao()
    expect(vozes.listar()).toHaveLength(13)
    expect(criar().semear_padrao().map((v) => v.id)).toEqual(['padrao-narrador_f'])
    expect(vozes.listar()).toHaveLength(14)
  })

  it('restaurar recria só as que faltam, com o mesmo id, descrição e semente', () => {
    vozes.semear_padrao()
    const antes = vozes.obter('padrao-crianca_f1')!
    vozes.excluir('padrao-crianca_f1')
    vozes.excluir('padrao-adulto_m2')
    expect(vozes.faltam_padrao()).toBe(2)
    expect(vozes.restaurar_padrao().map((v) => v.id).sort()).toEqual(['padrao-adulto_m2', 'padrao-crianca_f1'])
    const depois = vozes.obter('padrao-crianca_f1')!
    expect([depois.descricao, depois.semente]).toEqual([antes.descricao, antes.semente])
    expect(vozes.listar()).toHaveLength(14)
    expect(vozes.restaurar_padrao()).toEqual([])
    expect(vozes.faltam_padrao()).toBe(0)
  })

  it('o aviso fechado não volta', () => {
    vozes.semear_padrao()
    vozes.marcar_aviso_padrao_visto()
    expect(vozes.aviso_padrao()).toBe('visto')
    criar(VOZES_PADRAO.slice(0, 13))
    vozes.semear_padrao()
    expect(vozes.aviso_padrao()).toBe('visto')
  })

  it('voz criada pelo usuário não é padrão e vem depois das padrão', () => {
    vozes.semear_padrao()
    vozes.criar_desenhada({ nome: 'Aaa minha', descricao: 'Voz qualquer de teste', semente: 5 })
    const lista = vozes.listar()
    expect(lista[14]).toMatchObject({ nome: 'Aaa minha', padrao: false })
  })

  // renomear-voz · 1.1 · Restaurar nunca falha por nome ocupado: usa "<nome> (padrão)", "(padrão 2)"...
  it('restaurar uma padrão cujo nome foi ocupado usa "<nome> (padrão)" e mantém o id', () => {
    vozes.semear_padrao()
    vozes.excluir('padrao-narrador_m')
    vozes.criar_desenhada({ nome: 'Narrador', descricao: 'minha voz de narrador', semente: 3 })
    const restauradas = vozes.restaurar_padrao()
    expect(restauradas.map((v) => [v.id, v.nome])).toEqual([['padrao-narrador_m', 'Narrador (padrão)']])
    vozes.excluir('padrao-narrador_m')
    vozes.criar_desenhada({ nome: 'narrador (PADRÃO)', descricao: 'outra', semente: 4 })
    expect(vozes.restaurar_padrao().map((v) => v.nome)).toEqual(['Narrador (padrão 2)'])
  })
})
