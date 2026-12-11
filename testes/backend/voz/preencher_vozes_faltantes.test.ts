// vozes-ampliadas · 3.4 (D10) · Inicialização: só os personagens sem voz recebem uma (spec voz-tts "Voz para os
// personagens sem voz dos projetos existentes": "Série travada ganha voz" e "Voz repetida preservada").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { criar_vozes_locais } from '../../../backend/voz/vozes_locais'
import { preencher_vozes_faltantes } from '../../../backend/voz/preencher_vozes_faltantes'
import type { VozPadrao } from '../../../compartilhado/contratos/vozes_padrao'

let tmp: BancoTemporario

const voz = (chave: string, idioma: 'pt' | 'en', genero: 'feminino' | 'masculino', papel: 'personagem' | 'narrador' = 'personagem'): VozPadrao =>
  ({ chave, nome: chave, tipo: 'desenhada', idioma, papel, genero, faixa_etaria: 'adulto', semente: 1, descricao: chave })

beforeEach(() => {
  tmp = banco_temporario()
  criar_vozes_locais({
    banco: tmp.banco, workspace: mkdtempSync(path.join(tmpdir(), 'gangoy-preencher-')), ffprobe: async () => 10, ffmpeg: async () => {},
    vozes_padrao: [
      voz('adulto_m1', 'pt', 'masculino'), voz('adulto_m2', 'pt', 'masculino'), voz('adulto_m3', 'pt', 'masculino'),
      voz('adulto_f1', 'pt', 'feminino'), voz('narrador_f', 'pt', 'feminino', 'narrador'),
      voz('en_adulto_m1', 'en', 'masculino'), voz('en_adulto_f1', 'en', 'feminino'),
    ],
  }).semear_padrao()
})
afterEach(() => tmp.fechar())

const voz_de = (id: string) => (tmp.banco.prepare('SELECT voz FROM personagens WHERE id = ?').get(id) as { voz: string | null }).voz

// `criar_personagem` recusa voz repetida; por isso a voz é gravada direto, com `criado_em` crescente.
let relogio = 1_000
function ficha(projeto: string, id: string, nome: string, genero: 'feminino' | 'masculino' | null, voz: string | null, tipo: 'personagem' | 'objeto' = 'personagem'): string {
  const criada = criar_personagem(tmp.banco, projeto, { nome, descricao_visual: nome, genero, faixa_etaria: genero ? 'adulto' : null, voz: null, tipo })
  tmp.banco.prepare('UPDATE personagens SET id = ?, voz = ?, criado_em = ? WHERE id = ?').run(id, voz, relogio++, criada.id)
  return id
}

describe('preencher vozes faltantes', () => {
  it('série travada ganha voz: o terceiro homem recebe m3, os outros não mudam e a segunda execução não muda nada', () => {
    const p = projeto_de_teste(tmp.banco)
    const a = ficha(p, `${p}-1`, 'A', 'masculino', 'voxcpm/padrao-adulto_m1')
    const b = ficha(p, `${p}-2`, 'B', 'masculino', 'voxcpm/padrao-adulto_m2')
    const c = ficha(p, `${p}-3`, 'C', 'masculino', null)
    expect(preencher_vozes_faltantes(tmp.banco)).toBe(1)
    expect([voz_de(a), voz_de(b), voz_de(c)]).toEqual(['voxcpm/padrao-adulto_m1', 'voxcpm/padrao-adulto_m2', 'voxcpm/padrao-adulto_m3'])
    expect(preencher_vozes_faltantes(tmp.banco)).toBe(0)
  })

  it('voz repetida preservada: Ana e Bia continuam com a mesma voz', () => {
    const p = projeto_de_teste(tmp.banco)
    const ana = ficha(p, `${p}-1`, 'Ana', 'feminino', 'voxcpm/padrao-adulto_f1')
    const bia = ficha(p, `${p}-2`, 'Bia', 'feminino', 'voxcpm/padrao-adulto_f1')
    expect(preencher_vozes_faltantes(tmp.banco)).toBe(0)
    expect([voz_de(ana), voz_de(bia)]).toEqual(['voxcpm/padrao-adulto_f1', 'voxcpm/padrao-adulto_f1'])
  })

  it('o canal en recebe só vozes do conjunto en; sem gênero, objeto e sem candidata ficam sem voz', () => {
    const canal_en = canal_semente(tmp.banco, 'Canal en')
    tmp.banco.prepare("UPDATE canais SET idioma = 'en' WHERE id = ?").run(canal_en)
    const p = projeto_de_teste(tmp.banco, 5, canal_en)
    const h = ficha(p, `${p}-1`, 'H', 'masculino', null)
    const sem_genero = ficha(p, `${p}-2`, 'S', null, null)
    const pedra = ficha(p, `${p}-3`, 'Pedra', null, null, 'objeto')
    expect(preencher_vozes_faltantes(tmp.banco)).toBe(1)
    expect(voz_de(h)).toBe('voxcpm/padrao-en_adulto_m1')
    expect(voz_de(sem_genero)).toBe(null)
    expect(voz_de(pedra)).toBe(null)
  })

  it('a voz do narrador do projeto e as de narrador padrão não vão para personagem', () => {
    const p = projeto_de_teste(tmp.banco)
    tmp.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run('voxcpm/padrao-adulto_f1', p)
    const ana = ficha(p, `${p}-1`, 'Ana', 'feminino', null)
    expect(preencher_vozes_faltantes(tmp.banco)).toBe(0)
    expect(voz_de(ana)).toBe(null)
  })

  it('sem voz livre, recebe a menos usada (empate pela ordem)', () => {
    const p = projeto_de_teste(tmp.banco)
    ficha(p, `${p}-1`, 'A', 'masculino', 'voxcpm/padrao-adulto_m1')
    ficha(p, `${p}-2`, 'B', 'masculino', 'voxcpm/padrao-adulto_m1')
    ficha(p, `${p}-3`, 'C', 'masculino', 'voxcpm/padrao-adulto_m2')
    ficha(p, `${p}-4`, 'D', 'masculino', 'voxcpm/padrao-adulto_m3')
    ficha(p, `${p}-5`, 'E', 'masculino', 'voxcpm/padrao-adulto_m3')
    const novo = ficha(p, `${p}-6`, 'F', 'masculino', null)
    expect(preencher_vozes_faltantes(tmp.banco)).toBe(1)
    expect(voz_de(novo)).toBe('voxcpm/padrao-adulto_m2')
  })

  // vozes-automaticas · 1.4 (D8): a voz gerada de uma série não é escolhida em outra.
  it('voz da série A não entra na escolha da série B, mas entra na da A', () => {
    const a = projeto_de_teste(tmp.banco)
    const b = projeto_de_teste(tmp.banco)
    const vozes = criar_vozes_locais({ banco: tmp.banco, workspace: mkdtempSync(path.join(tmpdir(), 'gangoy-preencher-')), ffprobe: async () => 10, ffmpeg: async () => {} })
    const da_a = vozes.criar_desenhada({ nome: 'Homem · A', descricao: 'voz da A', semente: 9, genero: 'masculino', faixa_etaria: 'adulto', projeto_id: a, idioma: 'pt' })
    // todas as vozes masculinas padrão em uso nas duas séries: sobra só a gerada, e só para a A
    for (const p of [a, b]) {
      ficha(p, `${p}-1`, 'A', 'masculino', 'voxcpm/padrao-adulto_m1')
      ficha(p, `${p}-2`, 'B', 'masculino', 'voxcpm/padrao-adulto_m2')
      ficha(p, `${p}-3`, 'C', 'masculino', 'voxcpm/padrao-adulto_m3')
    }
    const na_a = ficha(a, `${a}-4`, 'D', 'masculino', null)
    const na_b = ficha(b, `${b}-4`, 'D', 'masculino', null)
    expect(preencher_vozes_faltantes(tmp.banco)).toBe(2)
    expect(voz_de(na_a)).toBe(da_a.voz_id)
    expect(voz_de(na_b)).not.toBe(da_a.voz_id)
  })
})
