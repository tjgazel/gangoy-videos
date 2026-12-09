// imagem-real-por-cena · 3.1 · Migration 010_checkpoint (spec projetos — Checkpoint do projeto):
//  - projetos.checkpoint (TEXT, NULL): arquivo do checkpoint SDXL escolhido para o projeto
//  - projeto criado antes da 010 → `obter_projeto` devolve checkpoint null
//  - `criar_projeto` com checkpoint grava e devolve; `atualizar_projeto` troca e preserva
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { atualizar_projeto, criar_projeto, obter_projeto } from '../../../backend/projetos/projetos'
import { esquema_projeto_resposta } from '../../../compartilhado/contratos/projeto'

let dir: string

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-mig010-'))
})

afterAll(() => {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const base = { titulo: 'Teste', descricao: '', modelo: 'm', resolucao: '720p' as const, duracao_cena_s: 5, num_cenas: 2, modo_voz: 'narrado' as const, voz_narrador: 'pf_dora' }

describe('migration 010_checkpoint', () => {
  it('coluna projetos.checkpoint TEXT NULL', () => {
    const banco = abrir_banco(path.join(dir, 'a.sqlite'))
    const col = (banco.prepare('PRAGMA table_info(projetos)').all() as { name: string; type: string; notnull: number }[]).find((c) => c.name === 'checkpoint')
    expect(col).toBeDefined()
    expect(col!.type.toUpperCase()).toBe('TEXT')
    expect(col!.notnull).toBe(0)
    banco.close()
  })

  it('projeto criado antes da 010 volta com checkpoint null depois dela', () => {
    const arquivo = path.join(dir, 'antigo.sqlite')
    const banco = abrir_banco(arquivo)
    const id = criar_projeto(banco, base).id
    // Simula um banco anterior à 010: remove a coluna e o registro da migration.
    banco.exec('ALTER TABLE projetos DROP COLUMN checkpoint')
    banco.prepare("DELETE FROM migrations WHERE nome LIKE '010%'").run()
    banco.close()

    const reaberto = abrir_banco(arquivo)
    const projeto = obter_projeto(reaberto, id)
    expect(projeto).not.toBeNull()
    expect(projeto!.checkpoint).toBeNull()
    reaberto.close()
  })

  it('criar_projeto com checkpoint grava e devolve; sem checkpoint devolve null', () => {
    const banco = abrir_banco(path.join(dir, 'b.sqlite'))
    const com = criar_projeto(banco, { ...base, checkpoint: 'sdxl.safetensors' })
    expect(com.checkpoint).toBe('sdxl.safetensors')
    expect(obter_projeto(banco, com.id)!.checkpoint).toBe('sdxl.safetensors')
    const sem = criar_projeto(banco, { ...base, titulo: 'Outro' })
    expect(sem.checkpoint).toBeNull()
    expect(esquema_projeto_resposta.safeParse(com).success).toBe(true)
    banco.close()
  })

  it('atualizar_projeto troca o checkpoint e preserva quando o campo não vem', () => {
    const banco = abrir_banco(path.join(dir, 'c.sqlite'))
    const p = criar_projeto(banco, { ...base, checkpoint: 'a.safetensors' })
    const preservado = atualizar_projeto(banco, p.id, { ...base, titulo: 'Novo' })
    expect(preservado!.checkpoint).toBe('a.safetensors')
    const trocado = atualizar_projeto(banco, p.id, { ...base, checkpoint: 'b.safetensors' })
    expect(trocado!.checkpoint).toBe('b.safetensors')
    const limpo = atualizar_projeto(banco, p.id, { ...base, checkpoint: null })
    expect(limpo!.checkpoint).toBeNull()
    banco.close()
  })
})
