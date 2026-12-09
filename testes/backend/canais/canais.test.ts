// estudio-base · 1.2 · D5/D6/D8 · Módulo de canais: criação com padrões, nome único sem acento,
// validação zod, num_series, exclusão com séries, mescla da marca e vínculo com referências.
import { afterEach, describe, expect, it } from 'vitest'
import {
  criar_canal,
  editar_canal,
  excluir_canal,
  ler_canal,
  listar_canais,
  nome_chave,
  vincular_referencias,
} from '../../../backend/canais/canais'
import { validar_canal_criacao, validar_canal_edicao } from '../../../backend/canais/esquema_canal'
import { MARCA_PADRAO } from '../../../compartilhado/contratos/canal'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'

let tmp: BancoTemporario | null = null
afterEach(() => { tmp?.fechar(); tmp = null })

function preparar() {
  tmp = banco_temporario()
  return tmp.banco
}

function status_do_erro(fn: () => unknown): number | null {
  try { fn() } catch (e) { return e instanceof ErroOperacional ? e.status : -1 }
  return null
}

function inserir_referencia(banco: ReturnType<typeof preparar>, id: string, nome: string): void {
  banco.prepare(`
    INSERT INTO referencias (id, tipo, url, nome, idioma, estado, criada_em, atualizada_em)
    VALUES (?, 'canal', ?, ?, 'pt', 'estudada', 1, 1)
  `).run(id, `https://youtube.com/@${id}`, nome)
}

describe('nome_chave', () => {
  it('normaliza maiúsculas, acentos e espaços', () => {
    expect(nome_chave('  Gangoy   Bíblia ')).toBe('gangoy biblia')
  })
})

describe('esquema_canal', () => {
  it('recusa idioma "es" citando o campo', () => {
    const r = validar_canal_criacao({ nome: 'X', idioma: 'es' })
    expect(r.valido).toBe(false)
    if (!r.valido) expect(r.problemas.map((p) => p.campo)).toContain('idioma')
  })

  it('recusa cor "#FFF" citando marca.cor_principal', () => {
    const r = validar_canal_edicao({ marca: { cor_principal: '#FFF' } })
    expect(r.valido).toBe(false)
    if (!r.valido) expect(r.problemas.map((p) => p.campo)).toContain('marca.cor_principal')
  })

  it('recusa nome vazio e fonte fora da lista', () => {
    expect(validar_canal_criacao({ nome: '   ' }).valido).toBe(false)
    expect(validar_canal_criacao({ nome: 'X', marca: { fonte_titulos: 'Comic Sans' } }).valido).toBe(false)
  })

  it('aceita criação só com nome (com trim)', () => {
    const r = validar_canal_criacao({ nome: '  Gangoy  ' })
    expect(r.valido).toBe(true)
    if (r.valido) expect(r.valor.nome).toBe('Gangoy')
  })
})

describe('canais', () => {
  it('cria só com nome e devolve os padrões', () => {
    const banco = preparar()
    const canal = criar_canal(banco, { nome: 'Gangoy Bíblia' })
    expect(canal.idioma).toBe('pt')
    expect(canal.feito_para_criancas).toBe(false)
    expect(canal.publico).toBe('')
    expect(canal.marca).toEqual(MARCA_PADRAO)
    expect(typeof canal.criado_em).toBe('number')
  })

  it('nome repetido sem acento dá conflito', () => {
    const banco = preparar()
    criar_canal(banco, { nome: 'Gangoy Bíblia' })
    expect(status_do_erro(() => criar_canal(banco, { nome: 'gangoy biblia' }))).toBe(409)
  })

  it('lista com num_series', () => {
    const banco = preparar()
    const a = criar_canal(banco, { nome: 'A' })
    criar_canal(banco, { nome: 'B' })
    const projeto = projeto_de_teste(banco)
    banco.prepare('UPDATE projetos SET canal_id = ? WHERE id = ?').run(a.id, projeto)
    const lista = listar_canais(banco)
    expect(lista).toHaveLength(2)
    expect(lista.find((c) => c.id === a.id)?.num_series).toBe(1)
    expect(lista.find((c) => c.nome === 'B')?.num_series).toBe(0)
  })

  it('excluir com série dá conflito; sem série apaga', () => {
    const banco = preparar()
    const a = criar_canal(banco, { nome: 'A' })
    const b = criar_canal(banco, { nome: 'B' })
    const projeto = projeto_de_teste(banco)
    banco.prepare('UPDATE projetos SET canal_id = ? WHERE id = ?').run(a.id, projeto)
    expect(status_do_erro(() => excluir_canal(banco, a.id))).toBe(409)
    expect(ler_canal(banco, a.id)).not.toBeNull()
    excluir_canal(banco, b.id)
    expect(ler_canal(banco, b.id)).toBeNull()
    expect(status_do_erro(() => excluir_canal(banco, 'nao-existe'))).toBe(404)
  })

  it('editar mescla a marca e confere o nome único', () => {
    const banco = preparar()
    const a = criar_canal(banco, { nome: 'A' })
    criar_canal(banco, { nome: 'B' })
    const editado = editar_canal(banco, a.id, { marca: { cor_principal: '#C0392B' }, idioma: 'en' })
    expect(editado.marca).toEqual({ ...MARCA_PADRAO, cor_principal: '#C0392B' })
    expect(editado.idioma).toBe('en')
    expect(editado.atualizado_em).toBeGreaterThanOrEqual(a.atualizado_em)
    expect(status_do_erro(() => editar_canal(banco, a.id, { nome: 'b' }))).toBe(409)
    expect(editar_canal(banco, a.id, { nome: 'a' }).nome).toBe('a')
    expect(status_do_erro(() => editar_canal(banco, 'nao-existe', {}))).toBe(404)
  })

  it('vincular_referencias substitui o vínculo e ler_canal traz as referências', () => {
    const banco = preparar()
    const a = criar_canal(banco, { nome: 'A' })
    inserir_referencia(banco, 'r1', 'Ref Um')
    inserir_referencia(banco, 'r2', 'Ref Dois')
    vincular_referencias(banco, a.id, ['r1', 'r2'])
    expect(ler_canal(banco, a.id)?.referencias.map((r) => r.id).sort()).toEqual(['r1', 'r2'])
    vincular_referencias(banco, a.id, ['r2'])
    const lido = ler_canal(banco, a.id)
    expect(lido?.referencias).toEqual([{ id: 'r2', nome: 'Ref Dois', idioma: 'pt', estado: 'estudada' }])
    expect(status_do_erro(() => vincular_referencias(banco, a.id, ['r2', 'x']))).toBe(400)
    expect(ler_canal(banco, a.id)?.referencias).toHaveLength(1)
    expect(status_do_erro(() => vincular_referencias(banco, 'nao-existe', []))).toBe(404)
  })
})
