// F2 · T-1 · Alias do projeto (spec: projetos — Alias):
//  - "Minha Série Aventura" → "minha-serie-aventura"
//  - Segundo projeto com o mesmo título → "minha-serie-aventura-2"
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { gerar_alias, criar_projeto, obter_projeto } from '../../../backend/projetos/projetos'
import type { ProjetoEntrada } from '../../../backend/projetos/projetos'
import { canal_semente } from '../../apoio/canal_semente'

let dir: string
let arquivo: string
let banco: DatabaseSync

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-f2-alias-'))
  arquivo = path.join(dir, 'teste.sqlite')
  banco = abrir_banco(arquivo)
})

afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

function criar(titulo: string): void {
  const dados: ProjetoEntrada = {
    titulo,
    descricao: '',
    modelo: 'llama3:8b',
    estilo: null,
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 5,
    modo_voz: 'narrado',
    voz_narrador: 'pf_dora',
    canal_id: canal_semente(banco),
  }
  criar_projeto(banco, dados)
}

describe('F2 T-1 — alias do projeto', () => {
  it('gera alias a partir do título (minúsculo, sem acento, hífens)', () => {
    const projeto = criar_projeto(banco, {
      canal_id: canal_semente(banco),
      titulo: 'Minha Série Aventura',
      descricao: '',
      modelo: 'llama3:8b',
      estilo: null,
      resolucao: '720p',
      duracao_cena_s: 5,
      num_cenas: 5,
      modo_voz: 'narrado',
      voz_narrador: 'pf_dora',
    })
    expect(projeto.alias).toBe('minha-serie-aventura')
    // Alias devolvido também ao ler do banco
    const lido = obter_projeto(banco, projeto.id)
    expect(lido?.alias).toBe('minha-serie-aventura')
  })

  it('pasta já existente no disco (de um banco antigo) também conta como ocupada', () => {
    const ocupadas = new Set(['farol', 'farol-2'])
    expect(gerar_alias('Farol', banco, (a) => ocupadas.has(a))).toBe('farol-3')
    expect(gerar_alias('Outra', banco, (a) => ocupadas.has(a))).toBe('outra')
  })

  it('colisão: segundo projeto com o mesmo título recebe sufixo -2', () => {
    criar('Título Único')
    const segundo = criar_projeto(banco, {
      canal_id: canal_semente(banco),
      titulo: 'Título Único',
      descricao: '',
      modelo: 'llama3:8b',
      estilo: null,
      resolucao: '720p',
      duracao_cena_s: 5,
      num_cenas: 5,
      modo_voz: 'narrado',
      voz_narrador: 'pf_dora',
    })
    expect(segundo.alias).toBe('titulo-unico-2')
  })
})
