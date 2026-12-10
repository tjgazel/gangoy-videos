// F1 · T-2 · Projetos CRUD (C-1): criar, ler, listar, atualizar e excluir.
// A validação de entradas é de C-8 (T-1); aqui se testa o efeito no banco.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import {
  criar_projeto,
  excluir_projeto,
  listar_projetos,
  obter_projeto,
  atualizar_projeto,
} from '../../../backend/projetos/projetos'
import { canal_semente } from '../../apoio/canal_semente'

let dir_temp: string
let arquivo: string
let banco: DatabaseSync

beforeAll(() => {
  dir_temp = mkdtempSync(path.join(tmpdir(), 'gangoy-f1-proj-'))
  arquivo = path.join(dir_temp, 'teste.sqlite')
  banco = abrir_banco(arquivo)
})

afterAll(() => {
  banco.close()
  try { rmSync(dir_temp, { recursive: true, force: true }) } catch { /* já removido */ }
})

function dados_base() {
  return {
    titulo: 'Meu primeiro video',
    descricao: 'Descreve o conteúdo',
    modelo: 'llama3:8b',
    estilo: null as string | null,
    resolucao: '720p' as const,
    duracao_cena_s: 5,
    num_cenas: 5,
    modo_voz: 'narrado' as 'narrado' | 'personagens',
    voz_narrador: 'pf_dora',
    canal_id: canal_semente(banco),
  }
}

describe('F1 T-2 — projetos CRUD (C-1)', () => {
  it('cria e persiste: campos fornecidos + enredo nulo + criado_em preenchido', () => {
    const projeto = criar_projeto(banco, dados_base())
    expect(projeto.id).toBeTruthy()
    expect(projeto.titulo).toBe('Meu primeiro video')
    expect(projeto.descricao).toBe('Descreve o conteúdo')
    expect(projeto.modelo).toBe('llama3:8b')
    expect(projeto.enredo).toBeNull()
    expect(projeto.criado_em).toBeGreaterThanOrEqual(0)
    expect(projeto.atualizado_em).toBeGreaterThanOrEqual(projeto.criado_em)

    // Persiste em novo acesso ao banco (simula reinício)
    const banco2 = abrir_banco(arquivo)
    const r = obter_projeto(banco2, projeto.id)
    expect(r).not.toBeNull()
    expect(r?.titulo).toBe('Meu primeiro video')
    banco2.close()
  })

  it('lê por ID: projeto inexistente → null (equivalente ao 404)', () => {
    expect(obter_projeto(banco, 'id-inexistente-123')).toBeNull()
  })

  it('lista em ordem descendente por data (mais recente antes)', async () => {
    await new Promise((r) => setTimeout(r, 5))
    criar_projeto(banco, { ...dados_base(), titulo: 'Segundo video (mais recente)' })
    const lista = listar_projetos(banco)
    expect(lista.length).toBeGreaterThanOrEqual(2)
    // O último criado aparece primeiro
    expect(lista[0].titulo).toBe('Segundo video (mais recente)')
  })

  it('atualiza: muda titulo e num_cenas, atualizado_em ≥ criado_em', () => {
    const projeto = criar_projeto(banco, dados_base())
    const novo = atualizar_projeto(banco, projeto.id, {
      ...dados_base(),
      titulo: 'Título atualizado',
      num_cenas: 10,
    })
    expect(novo).not.toBeNull()
    expect(novo?.titulo).toBe('Título atualizado')
    expect(novo?.num_cenas).toBe(10)
    expect(novo!.atualizado_em).toBeGreaterThanOrEqual(projeto.criado_em)
  })

  it('atualiza: projeto inexistente → null', () => {
    expect(atualizar_projeto(banco, 'id-inexistente', dados_base())).toBeNull()
  })

  it('exclui: projeto criado → excluído → obter_projeto devolve null', () => {
    const projeto = criar_projeto(banco, { ...dados_base(), titulo: 'Para excluir' })
    excluir_projeto(banco, projeto.id)
    expect(obter_projeto(banco, projeto.id)).toBeNull()
  })
})
