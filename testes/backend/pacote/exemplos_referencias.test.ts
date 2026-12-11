// pacote-publicacao · 2.1 (D3) · Exemplos das referências para o pacote (spec pacote-episodio: "Exemplos das
// referências estudadas"): referências do canal mais as do formato de origem, sem repetir; 8 títulos de mais views
// e até 3 ganchos das fichas; e `exemplos` no `GET` do pacote.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_referencias, type Referencias } from '../../../backend/referencias/referencias'
import { criar_formatos } from '../../../backend/formatos/formatos'
import { exemplos_das_referencias } from '../../../backend/pacote/exemplos_referencias'
import { canal_semente } from '../../apoio/canal_semente'
import { dados_formato_padrao_teste, formato_json_padrao_teste, origem_campos_padrao_teste } from '../../apoio/formato_padrao'
import type { FichaVideo } from '../../../compartilhado/contratos/referencias'
import type { RespostaPacote } from '../../../compartilhado/contratos/pacote'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let banco: DatabaseSync
let refs: Referencias
let canal_id: string

const ficha = (gancho: string | null): FichaVideo => ({
  medidos: { duracao_s: 300, planos: 10, duracao_media_plano_s: 3, cortes_por_minuto: 10, palavras_por_minuto: 150, idioma: 'pt', lufs: null, silencio_percentual: null, trilha_percentual: 30 },
  descritos: {
    estilo_visual: '', personagem_fixo: null, texto_na_tela: '', paleta: '', estrutura: '', gancho: gancho === null ? null : { tempo_s: 0, texto: gancho },
    primeira_virada: null, tom: '', transicoes: '',
  },
  fala_medida: true, licoes: [], como_reproduzir: '', quadros: [],
})

function referencia_com_videos(nome: string, qtd: number, prefixo: string, views_base = 1000): string {
  const id = refs.criar({ tipo: 'canal', url: `https://www.youtube.com/@${nome}`, nome }).id
  refs.gravar_videos(id, Array.from({ length: qtd }, (_, i) => ({ id: `${prefixo}${i}`, titulo: `Título ${prefixo}${i}`, duracao_s: 60, views: views_base + i, publicado_em: null })))
  return id
}

const ligar_canal = (ref_id: string) => banco.prepare('INSERT INTO canal_referencias (canal_id, referencia_id) VALUES (?, ?)').run(canal_id, ref_id)
function formato_de_origem(referencias_ids: string[]): string {
  const f = criar_formatos({ banco }).criar_de_referencias({ nome: 'F', descricao: '', referencias_ids, dados: dados_formato_padrao_teste(), origem_campos: origem_campos_padrao_teste() })
  banco.prepare("UPDATE projetos SET formato_origem_id = ? WHERE id = 'p1'").run(f.id)
  return f.id
}

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'exemplos-'))
  banco = abrir_banco(path.join(dir, 'g.sqlite'), { dir_migrations: DIR_MIGRATIONS, log: () => {} })
  refs = criar_referencias({ banco })
  canal_id = canal_semente(banco)
  banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'S', 1, 1, ?, ?)").run(canal_id, formato_json_padrao_teste())
  banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E1', 'R1')").run()
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('exemplos_das_referencias', () => {
  it('canal com 12 vídeos e formato de origem apontando para a mesma referência: 8 títulos de mais views, sem repetição', () => {
    const r = referencia_com_videos('canal-a', 12, 'a')
    ligar_canal(r)
    formato_de_origem([r])
    const ex = exemplos_das_referencias(banco, 'p1')
    expect(ex.titulos).toHaveLength(8)
    expect(ex.titulos[0]).toBe('Título a11')
    expect(ex.titulos[7]).toBe('Título a4')
    expect(new Set(ex.titulos).size).toBe(8)
  })

  it('junta as referências do canal e as do formato de origem e ordena tudo por views', () => {
    const a = referencia_com_videos('canal-a', 3, 'a', 100)
    const b = referencia_com_videos('canal-b', 3, 'b', 5000)
    ligar_canal(a)
    formato_de_origem([b, a])
    const ex = exemplos_das_referencias(banco, 'p1')
    expect(ex.titulos).toEqual(['Título b2', 'Título b1', 'Título b0', 'Título a2', 'Título a1', 'Título a0'])
  })

  it('até 3 ganchos das fichas, sem texto vazio nem repetido', () => {
    const r = referencia_com_videos('canal-a', 5, 'a')
    ligar_canal(r)
    const ganchos = ['gancho 0', 'gancho 1', 'gancho 1', null, 'gancho 4']
    ganchos.forEach((g, i) => refs.gravar_ficha_video(r, `a${i}`, ficha(g)))
    const ex = exemplos_das_referencias(banco, 'p1')
    expect(ex.ganchos).toHaveLength(3)
    expect(new Set(ex.ganchos).size).toBe(3)
    expect(ex.ganchos).toEqual(['gancho 4', 'gancho 1', 'gancho 0'])
  })

  it('sem referência no canal e com formato de origem pronto: tudo vazio', () => {
    expect(exemplos_das_referencias(banco, 'p1')).toEqual({ titulos: [], ganchos: [] })
    formato_de_origem([])
    expect(exemplos_das_referencias(banco, 'p1')).toEqual({ titulos: [], ganchos: [] })
  })

  it('série inexistente devolve vazio', () => {
    expect(exemplos_das_referencias(banco, 'nao')).toEqual({ titulos: [], ganchos: [] })
  })
})

describe('GET do pacote traz os exemplos', () => {
  let inst: InstanciaServidor
  beforeEach(async () => {
    inst = criar_servidor({ caminho_banco: path.join(dir, 'srv.sqlite'), porta: 0, url_ollama: 'http://127.0.0.1:1', url_comfyui: 'http://127.0.0.1:1' })
    await inst.iniciar()
    const c = canal_semente(inst.banco)
    inst.banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'S', 1, 1, ?, ?)").run(c, formato_json_padrao_teste())
    inst.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E1', 'R1')").run()
    const r = criar_referencias({ banco: inst.banco })
    const id = r.criar({ tipo: 'canal', url: 'https://www.youtube.com/@x', nome: 'X' }).id
    r.gravar_videos(id, [{ id: 'v1', titulo: 'Mais visto', duracao_s: 60, views: 9, publicado_em: null }, { id: 'v2', titulo: 'Menos visto', duracao_s: 60, views: 1, publicado_em: null }])
    inst.banco.prepare('INSERT INTO canal_referencias (canal_id, referencia_id) VALUES (?, ?)').run(c, id)
  })
  afterEach(async () => { await inst.parar() })

  it('exemplos.titulos com os de mais views', async () => {
    const r = await fetch(`http://127.0.0.1:${inst.porta}/api/projetos/p1/episodios/1/pacote`)
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as RespostaPacote
    expect(corpo.exemplos.titulos).toEqual(['Mais visto', 'Menos visto'])
    expect(corpo.exemplos.ganchos).toEqual([])
  })
})
