// vozes-padrao · 2.3 · Troca das vozes antigas (spec voz-tts "Troca das vozes antigas": Projeto
// antigo trocado, Cenas antigas desatualizadas e Segunda inicialização; design D4).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { criar_vozes_locais } from '../../../backend/voz/vozes_locais'
import { migrar_vozes_antigas } from '../../../backend/voz/migrar_vozes_antigas'
import { assinatura_voz } from '../../../backend/midia/assinatura_cena'

let tmp: BancoTemporario
beforeEach(() => {
  tmp = banco_temporario()
  criar_vozes_locais({
    banco: tmp.banco, workspace: mkdtempSync(path.join(tmpdir(), 'gangoy-migrar-')),
    ffprobe: async () => 10, ffmpeg: async () => {},
  }).semear_padrao()
})
afterEach(() => tmp.fechar())

const narrador = (id: string) =>
  (tmp.banco.prepare('SELECT voz_narrador FROM projetos WHERE id = ?').get(id) as { voz_narrador: string }).voz_narrador
const voz_de = (id: string) =>
  (tmp.banco.prepare('SELECT voz FROM personagens WHERE id = ?').get(id) as { voz: string | null }).voz

describe('troca das vozes antigas', () => {
  it('troca narrador e personagens antigos pelas vozes padrão do mesmo gênero e faixa', () => {
    const p = projeto_de_teste(tmp.banco)
    const leo = criar_personagem(tmp.banco, p, { nome: 'Léo', descricao_visual: 'menino', genero: 'masculino', faixa_etaria: 'crianca', voz: 'kokoro/pm_alex@tom+3' })
    const ana = criar_personagem(tmp.banco, p, { nome: 'Ana', descricao_visual: 'mulher', genero: 'feminino', faixa_etaria: 'adulto', voz: 'eleven/abc123' })
    const sem = criar_personagem(tmp.banco, p, { nome: 'Rio', descricao_visual: 'rio', genero: null, voz: null })
    const ja = criar_personagem(tmp.banco, p, { nome: 'Bia', descricao_visual: 'moça', genero: 'feminino', voz: 'voxcpm/minha' })

    expect(migrar_vozes_antigas(tmp.banco)).toBe(3)
    expect(narrador(p)).toBe('voxcpm/padrao-narrador_f')
    expect(voz_de(leo.id)).toBe('voxcpm/padrao-crianca_m1')
    expect(voz_de(ana.id)).toBe('voxcpm/padrao-adulto_f1')
    expect(voz_de(sem.id)).toBe(null)
    expect(voz_de(ja.id)).toBe('voxcpm/minha')
  })

  it('narrador Kokoro masculino vira o narrador padrão masculino', () => {
    const p = projeto_de_teste(tmp.banco)
    tmp.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run('pm_alex:60+if_sara:40', p)
    migrar_vozes_antigas(tmp.banco)
    expect(narrador(p)).toBe('voxcpm/padrao-narrador_m')
  })

  it('dois personagens antigos do mesmo gênero e faixa entram no rodízio', () => {
    const p = projeto_de_teste(tmp.banco)
    const a = criar_personagem(tmp.banco, p, { nome: 'A', descricao_visual: 'x', genero: 'feminino', faixa_etaria: 'idoso', voz: 'pf_dora@tom-2' })
    const b = criar_personagem(tmp.banco, p, { nome: 'B', descricao_visual: 'x', genero: 'feminino', faixa_etaria: 'idoso', voz: 'pf_dora@tom-3' })
    migrar_vozes_antigas(tmp.banco)
    expect(new Set([voz_de(a.id), voz_de(b.id)])).toEqual(new Set(['voxcpm/padrao-idoso_f1', 'voxcpm/padrao-idoso_f2']))
  })

  it('a cena gravada com a voz antiga fica desatualizada', () => {
    expect(assinatura_voz('Olá.', 'pf_dora')).not.toBe(assinatura_voz('Olá.', 'voxcpm/padrao-narrador_f'))
  })

  it('a segunda execução não muda nada', () => {
    const p = projeto_de_teste(tmp.banco)
    criar_personagem(tmp.banco, p, { nome: 'Ana', descricao_visual: 'x', genero: 'feminino', voz: 'pf_ana' })
    expect(migrar_vozes_antigas(tmp.banco)).toBe(2)
    expect(migrar_vozes_antigas(tmp.banco)).toBe(0)
  })
})
