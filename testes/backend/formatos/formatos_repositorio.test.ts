// formatos · 1.3 · Prontos (D3) e repositório da biblioteca (spec formatos-serie: "Biblioteca global de formatos",
// "Modelos prontos só leitura", "Apagar formato sem afetar séries").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { criar_formatos, type Formatos } from '../../../backend/formatos/formatos'
import { DADOS_FICCAO, FORMATOS_PRONTOS, ID_PRONTO_DOCUMENTAL, ID_PRONTO_FICCAO, ID_PRONTO_LISTA } from '../../../backend/formatos/prontos'
import { CAMINHOS_FORMATO, dados_formato_schema } from '../../../compartilhado/contratos/formato'
import { canal_semente } from '../../apoio/canal_semente'
import { dados_formato_padrao_teste } from '../../apoio/formato_padrao'

let dir: string
let banco: DatabaseSync
let repo: Formatos
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-formatos-'))
  banco = abrir_banco(path.join(dir, 'a.sqlite'))
  repo = criar_formatos({ banco })
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const status_do_erro = (fn: () => unknown): number | undefined => {
  try { fn() } catch (e) { return e instanceof ErroOperacional ? e.status : -1 }
  return undefined
}

describe('prontos', () => {
  it('são 3, com ids fixos e valores de D3 válidos no zod', () => {
    expect(FORMATOS_PRONTOS.map((f) => f.id)).toEqual([ID_PRONTO_FICCAO, ID_PRONTO_DOCUMENTAL, ID_PRONTO_LISTA])
    expect([ID_PRONTO_FICCAO, ID_PRONTO_DOCUMENTAL, ID_PRONTO_LISTA]).toEqual(['pronto:ficcao', 'pronto:documental', 'pronto:lista'])
    for (const f of FORMATOS_PRONTOS) {
      expect(dados_formato_schema.safeParse(f.dados).success).toBe(true)
      expect(Object.keys(f.origem_campos).sort()).toEqual([...CAMINHOS_FORMATO].sort())
      expect(f.dados.forma.promessa_s).toBe(25)
    }
    const [ficcao, doc, lista] = FORMATOS_PRONTOS.map((f) => f.dados)
    expect([ficcao.falas, ficcao.corpo.tipo, ficcao.forma.ppm, ficcao.forma.duracao_min]).toEqual(['dialogo', 'livre', 150, 5])
    expect([doc.falas, doc.corpo.tipo, doc.forma.ppm, doc.forma.duracao_min]).toEqual(['so_narrador', 'cronologia', 155, 8])
    expect([lista.falas, lista.corpo.tipo, lista.forma.ppm, lista.forma.duracao_min]).toEqual(['so_narrador', 'lista', 160, 8])
    expect(doc.estilo_cena).toMatchObject({ proporcao_grafico: 0.2, proporcao_video_ia: 0.1, efeitos: 'poucos', graficos: ['cartela', 'numero', 'citacao'] })
    expect(lista.estilo_cena).toMatchObject({ proporcao_grafico: 0.3, proporcao_video_ia: 0.1, efeitos: 'poucos', graficos: ['cartela', 'numero', 'lista'] })
  })

  it('o literal de Ficção da 003_formatos.sql é igual ao pronto, fora duracao_min', () => {
    const sql = readFileSync(path.resolve(__dirname, '../../../banco/migrations/003_formatos.sql'), 'utf-8')
    const m = /json\('(\{"forma".*?\})'\)/.exec(sql)
    expect(m).not.toBeNull()
    const literal = JSON.parse(m![1]) as typeof DADOS_FICCAO
    const { duracao_min: _a, ...forma_literal } = literal.forma
    const { duracao_min: _b, ...forma_pronto } = DADOS_FICCAO.forma
    expect({ ...literal, forma: forma_literal }).toEqual({ ...DADOS_FICCAO, forma: forma_pronto })
  })
})

describe('repositório de formatos', () => {
  it('lista os prontos primeiro e depois os da biblioteca', () => {
    const a = repo.criar({ nome: 'A', dados: dados_formato_padrao_teste() })
    const lista = repo.listar()
    expect(lista.map((f) => f.id)).toEqual([ID_PRONTO_FICCAO, ID_PRONTO_DOCUMENTAL, ID_PRONTO_LISTA, a.id])
    expect(lista[0].origem).toBe('pronto')
  })

  it('cria do zero com origem zero e campos de origem voce', () => {
    const f = repo.criar({ nome: 'Meu', descricao: 'd', dados: dados_formato_padrao_teste() })
    expect(f).toMatchObject({ nome: 'Meu', descricao: 'd', origem: 'zero', referencias_ids: [] })
    expect(Object.values(f.origem_campos).every((o) => o === 'voce')).toBe(true)
    expect(Object.keys(f.origem_campos).sort()).toEqual([...CAMINHOS_FORMATO].sort())
    expect(repo.obter(f.id)).toEqual(f)
  })

  it('obtém pronto e devolve nulo para inexistente', () => {
    expect(repo.obter(ID_PRONTO_LISTA)?.nome).toBe('Lista / Top N')
    expect(repo.obter('nao-existe')).toBeNull()
  })

  it('atualizar grava voce só nos campos cujo valor mudou', () => {
    const f = repo.criar({ nome: 'Meu', dados: dados_formato_padrao_teste() })
    banco.prepare('UPDATE formatos SET origem_campos = ? WHERE id = ?')
      .run(JSON.stringify(Object.fromEntries(CAMINHOS_FORMATO.map((c) => [c, 'ia']))), f.id)
    const novos = dados_formato_padrao_teste()
    novos.forma.ppm = 170
    novos.estilo_cena.graficos = ['cartela', 'numero']
    const r = repo.atualizar(f.id, { nome: 'Outro', dados: novos })
    expect(r.nome).toBe('Outro')
    expect(r.dados.forma.ppm).toBe(170)
    expect(r.origem_campos['forma.ppm']).toBe('voce')
    expect(r.origem_campos['estilo_cena.graficos']).toBe('voce')
    expect(r.origem_campos['tom']).toBe('ia')
    expect(r.origem_campos['forma.gancho']).toBe('ia')
    expect(repo.obter(f.id)?.dados.forma.ppm).toBe(170)
  })

  it('duplica pronto e formato da biblioteca como cópia', () => {
    const c = repo.duplicar(ID_PRONTO_DOCUMENTAL)
    expect(c.id).not.toBe(ID_PRONTO_DOCUMENTAL)
    expect(c).toMatchObject({ origem: 'copia', dados: FORMATOS_PRONTOS[1].dados })
    expect(c.nome).toContain('Documental narrado')
    const c2 = repo.duplicar(c.id)
    expect(c2.origem).toBe('copia')
    expect(c2.id).not.toBe(c.id)
    expect(repo.listar()).toHaveLength(5)
  })

  it('apagar zera formato_origem_id das séries, que mantêm a cópia', () => {
    const f = repo.criar({ nome: 'Meu', dados: dados_formato_padrao_teste() })
    const canal = canal_semente(banco)
    const formato_json = JSON.stringify({ dados: f.dados, origem_campos: f.origem_campos })
    for (const [id, origem] of [['p1', f.id], ['p2', ID_PRONTO_FICCAO]]) {
      banco.prepare('INSERT INTO projetos (id, titulo, canal_id, criado_em, atualizado_em, formato, formato_origem_id) VALUES (?, ?, ?, 1, 1, ?, ?)')
        .run(id, id, canal, formato_json, origem)
    }
    repo.apagar(f.id)
    expect(repo.obter(f.id)).toBeNull()
    const linhas = banco.prepare('SELECT id, formato, formato_origem_id FROM projetos ORDER BY id').all() as { id: string; formato: string; formato_origem_id: string | null }[]
    expect(linhas[0].formato_origem_id).toBeNull()
    expect(linhas[0].formato).toBe(formato_json)
    expect(linhas[1].formato_origem_id).toBe(ID_PRONTO_FICCAO)
  })

  it('pronto não se atualiza nem se apaga (409); inexistente dá 404', () => {
    expect(status_do_erro(() => repo.atualizar(ID_PRONTO_FICCAO, { nome: 'x' }))).toBe(409)
    expect(status_do_erro(() => repo.apagar(ID_PRONTO_LISTA))).toBe(409)
    expect(status_do_erro(() => repo.atualizar('nao-existe', { nome: 'x' }))).toBe(404)
    expect(status_do_erro(() => repo.apagar('nao-existe'))).toBe(404)
    expect(status_do_erro(() => repo.duplicar('nao-existe'))).toBe(404)
  })
})
