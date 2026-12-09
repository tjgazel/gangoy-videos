// voz-exclusiva-personagem · 4.1 · Ajuste das vozes dos projetos existentes (spec voz-tts "Ajuste das
// vozes dos projetos existentes": Voz dividida e Sem voz livre; design D5).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { criar_vozes_locais } from '../../../backend/voz/vozes_locais'
import { ajustar_vozes_exclusivas } from '../../../backend/voz/ajustar_vozes_exclusivas'

let tmp: BancoTemporario
beforeEach(() => {
  tmp = banco_temporario()
  criar_vozes_locais({
    banco: tmp.banco, workspace: mkdtempSync(path.join(tmpdir(), 'gangoy-ajustar-')),
    ffprobe: async () => 10, ffmpeg: async () => {},
  }).semear_padrao()
})
afterEach(() => tmp.fechar())

const voz_de = (id: string) =>
  (tmp.banco.prepare('SELECT voz FROM personagens WHERE id = ?').get(id) as { voz: string | null }).voz

// Cria a ficha sem voz, fixa o id e um `criado_em` crescente (o ajuste segue a ordem de criação) e grava
// a voz direto, porque `criar_personagem` recusa voz repetida ou do narrador.
let relogio = 1_000
function ficha(projeto: string, id: string, nome: string, genero: 'feminino' | 'masculino' | null, voz: string | null, tipo: 'personagem' | 'objeto' | 'cenario' = 'personagem'): string {
  const criada = criar_personagem(tmp.banco, projeto, { nome, descricao_visual: nome, genero, faixa_etaria: genero ? 'adulto' : null, voz: null, tipo })
  tmp.banco.prepare('UPDATE personagens SET id = ?, voz = ?, criado_em = ? WHERE id = ?').run(id, voz, relogio++, criada.id)
  return id
}

describe('ajuste das vozes exclusivas', () => {
  it('voz dividida: o primeiro mantém, os outros recebem voz livre; segunda execução não muda nada', () => {
    const p = projeto_de_teste(tmp.banco)
    const ana = ficha(p, `${p}-1`, 'Ana', 'feminino', 'voxcpm/padrao-adulto_f1')
    const bia = ficha(p, `${p}-2`, 'Bia', 'feminino', 'voxcpm/padrao-adulto_f1')
    const caio = ficha(p, `${p}-3`, 'Caio', 'masculino', 'voxcpm/padrao-narrador_m')

    expect(ajustar_vozes_exclusivas(tmp.banco)).toBe(2)
    expect(voz_de(ana)).toBe('voxcpm/padrao-adulto_f1')
    expect(voz_de(bia)).toBe('voxcpm/padrao-adulto_f2')
    expect(voz_de(caio)).toBe('voxcpm/padrao-adulto_m1')
    expect(ajustar_vozes_exclusivas(tmp.banco)).toBe(0)
  })

  it('sem voz livre: três homens com a mesma voz ficam com m1, m2 e sem voz', () => {
    const p = projeto_de_teste(tmp.banco)
    const a = ficha(p, `${p}-1`, 'A', 'masculino', 'voxcpm/padrao-adulto_m2')
    const b = ficha(p, `${p}-2`, 'B', 'masculino', 'voxcpm/padrao-adulto_m2')
    const c = ficha(p, `${p}-3`, 'C', 'masculino', 'voxcpm/padrao-adulto_m2')

    expect(ajustar_vozes_exclusivas(tmp.banco)).toBe(2)
    expect(voz_de(a)).toBe('voxcpm/padrao-adulto_m2')
    expect(voz_de(b)).toBe('voxcpm/padrao-adulto_m1')
    expect(voz_de(c)).toBe(null)
    expect(ajustar_vozes_exclusivas(tmp.banco)).toBe(0)
  })

  it('três homens com uma voz própria repetida ficam com m1, m2 e sem voz', () => {
    const p = projeto_de_teste(tmp.banco)
    const a = ficha(p, `${p}-1`, 'A', 'masculino', 'voxcpm/minha')
    const b = ficha(p, `${p}-2`, 'B', 'masculino', 'voxcpm/minha')
    const c = ficha(p, `${p}-3`, 'C', 'masculino', 'voxcpm/minha')

    expect(ajustar_vozes_exclusivas(tmp.banco)).toBe(2)
    expect(voz_de(a)).toBe('voxcpm/minha')
    expect(voz_de(b)).toBe('voxcpm/padrao-adulto_m1')
    expect(voz_de(c)).toBe('voxcpm/padrao-adulto_m2')
  })

  it('personagem com a voz do narrador do projeto perde a voz e recebe outra', () => {
    const p = projeto_de_teste(tmp.banco)
    tmp.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run('voxcpm/padrao-adulto_f1', p)
    const ana = ficha(p, `${p}-1`, 'Ana', 'feminino', 'voxcpm/padrao-adulto_f1')

    expect(ajustar_vozes_exclusivas(tmp.banco)).toBe(1)
    expect(voz_de(ana)).toBe('voxcpm/padrao-adulto_f2')
  })

  it('projetos diferentes não interferem e fichas de objeto/cenário são ignoradas', () => {
    const p1 = projeto_de_teste(tmp.banco)
    const p2 = projeto_de_teste(tmp.banco)
    const ana = ficha(p1, `${p1}-1`, 'Ana', 'feminino', 'voxcpm/padrao-adulto_f1')
    const bia = ficha(p2, `${p2}-1`, 'Bia', 'feminino', 'voxcpm/padrao-adulto_f1')
    const pedra = ficha(p1, `${p1}-0`, 'Pedra', null, null, 'objeto')
    const casa = ficha(p1, `${p1}-2`, 'Casa', null, null, 'cenario')

    expect(ajustar_vozes_exclusivas(tmp.banco)).toBe(0)
    expect(voz_de(ana)).toBe('voxcpm/padrao-adulto_f1')
    expect(voz_de(bia)).toBe('voxcpm/padrao-adulto_f1')
    expect(voz_de(pedra)).toBe(null)
    expect(voz_de(casa)).toBe(null)
  })
})
