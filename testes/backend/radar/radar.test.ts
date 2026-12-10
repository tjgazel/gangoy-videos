// descobrir-canais · 1.3 · Repositório do radar (spec radar-nichos: "Temas cadastrados" e "Ranking
// por idioma"). Banco em tmpdir com as migrações reais e workspace temporário; sem rede.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { canal_semente } from '../../apoio/canal_semente'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { pasta_radar_tema } from '../../../backend/nucleo/caminhos'
import { criar_radar, type DadosCandidato, type Radar } from '../../../backend/radar/radar'
import { criar_referencias } from '../../../backend/referencias/referencias'
import type { TemaEntrada } from '../../../compartilhado/contratos/radar'

let tmp: BancoTemporario
let workspace: string
let radar: Radar
let relogio: number

const tema_base: TemaEntrada = {
  nome: 'Mistérios históricos',
  palavras_chave: ['mistério', 'história', 'enigma'],
  exclusoes: ['gameplay', 'react'],
  idiomas: ['pt', 'en'],
}

function candidato(canal_yt_id: string, extra: Partial<DadosCandidato> = {}): DadosCandidato {
  return {
    canal_yt_id,
    nome: `Canal ${canal_yt_id}`,
    url: `https://www.youtube.com/channel/${canal_yt_id}`,
    idioma: 'pt',
    pais: 'BR',
    inscritos: 1000,
    views_total: 50_000,
    num_videos: 12,
    criado_no_youtube: '2026-01-01T00:00:00Z',
    amostra: [],
    nota: 50,
    componentes: { views_por_inscrito: 1 },
    parcial: false,
    ...extra,
  }
}

function esperar_erro(fn: () => unknown, status: number): ErroOperacional {
  try { fn() } catch (e) {
    expect(e).toBeInstanceOf(ErroOperacional)
    expect((e as ErroOperacional).status).toBe(status)
    return e as ErroOperacional
  }
  throw new Error('não lançou erro')
}

beforeEach(() => {
  tmp = banco_temporario()
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-radar-'))
  relogio = 1000
  let n = 0
  radar = criar_radar({ banco: tmp.banco, resolver_workspace: () => workspace, agora: () => relogio, gerar_id: () => `id-${++n}` })
})
afterEach(() => {
  tmp.fechar()
  rmSync(workspace, { recursive: true, force: true })
})

describe('temas', () => {
  it('cria o tema com os dados, sem termos e sem buscas', () => {
    const t = radar.criar_tema(tema_base)
    expect(t).toMatchObject({ id: 'id-1', nome: 'Mistérios históricos', idiomas: ['pt', 'en'], palavras_chave: tema_base.palavras_chave, exclusoes: tema_base.exclusoes, termos: {}, canal_id: null, criado_em: 1000, atualizado_em: 1000 })
    expect(radar.listar_buscas(t.id)).toEqual([])
  })

  it('lista (mais recente primeiro), obtém e devolve null para id desconhecido', () => {
    const a = radar.criar_tema(tema_base)
    relogio = 2000
    const b = radar.criar_tema({ ...tema_base, nome: 'Outro' })
    expect(radar.listar_temas().map((t) => t.id)).toEqual([b.id, a.id])
    expect(radar.obter_tema(a.id)?.nome).toBe('Mistérios históricos')
    expect(radar.obter_tema('nao-existe')).toBeNull()
  })

  it('nome repetido (sem diferenciar maiúsculas e acentos) é 409, também ao editar', () => {
    radar.criar_tema(tema_base)
    esperar_erro(() => radar.criar_tema({ ...tema_base, nome: '  MISTERIOS históricos ' }), 409)
    const outro = radar.criar_tema({ ...tema_base, nome: 'Outro' })
    esperar_erro(() => radar.editar_tema(outro.id, { ...tema_base, nome: 'mistérios HISTÓRICOS' }), 409)
    expect(radar.editar_tema(outro.id, { ...tema_base, nome: 'Outro' }).nome).toBe('Outro')
  })

  it('canal inexistente é 400 e nada é gravado', () => {
    esperar_erro(() => radar.criar_tema({ ...tema_base, canal_id: 'fantasma' }), 400)
    expect(radar.listar_temas()).toEqual([])
    const canal = canal_semente(tmp.banco)
    expect(radar.criar_tema({ ...tema_base, canal_id: canal }).canal_id).toBe(canal)
  })

  it('edita o tema, mantendo os termos quando não vêm e trocando quando vêm', () => {
    const t = radar.criar_tema({ ...tema_base, termos: { pt: ['a'], en: ['b'] } })
    relogio = 3000
    const e1 = radar.editar_tema(t.id, { ...tema_base, nome: 'Novo nome', idiomas: ['pt'] })
    expect(e1).toMatchObject({ nome: 'Novo nome', idiomas: ['pt'], termos: { pt: ['a'], en: ['b'] }, atualizado_em: 3000, criado_em: 1000 })
    const e2 = radar.editar_tema(t.id, { ...tema_base, termos: { pt: ['c', 'd'] } })
    expect(e2.termos).toEqual({ pt: ['c', 'd'] })
  })

  it('editar tema inexistente é 404', () => {
    esperar_erro(() => radar.editar_tema('nao-existe', tema_base), 404)
  })

  it('apaga o tema com buscas, candidatos e a pasta de thumbnails, sem apagar a referência estudada', () => {
    const t = radar.criar_tema(tema_base)
    const busca = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    const c = radar.gravar_candidato(t.id, busca.id, candidato('UC1'))
    tmp.banco.prepare("INSERT INTO referencias (id, tipo, url, nome, estado, criada_em, atualizada_em) VALUES ('r1', 'canal', 'https://www.youtube.com/@x', 'X', 'estudada', 1, 1)").run()
    tmp.banco.prepare("UPDATE candidatos SET estado = 'referencia', referencia_id = 'r1' WHERE id = ?").run(c.id)
    const pasta = path.join(pasta_radar_tema(workspace, t.id), 'thumbs', 'UC1')
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, '1.jpg'), 'x')

    radar.apagar_tema(t.id)

    expect(radar.obter_tema(t.id)).toBeNull()
    expect(radar.listar_buscas(t.id)).toEqual([])
    expect(radar.listar_candidatos(t.id)).toEqual([])
    expect(existsSync(pasta_radar_tema(workspace, t.id))).toBe(false)
    expect(tmp.banco.prepare("SELECT id FROM referencias WHERE id = 'r1'").get()).toBeTruthy()
    esperar_erro(() => radar.apagar_tema(t.id), 404)
  })
})

describe('candidatos', () => {
  it('grava o candidato novo no estado "novo", sem anterior nem triagem', () => {
    const t = radar.criar_tema(tema_base)
    const busca = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    const c = radar.gravar_candidato(t.id, busca.id, candidato('UC1', { parcial: true, pais: null }))
    expect(c).toMatchObject({ tema_id: t.id, canal_yt_id: 'UC1', estado: 'novo', anterior: null, triagem: null, referencia_id: null, busca_id: busca.id, parcial: true, pais: null, nota: 50, idioma: 'pt' })
    expect(radar.obter_candidato(c.id)).toEqual(c)
    expect(radar.obter_candidato('nao-existe')).toBeNull()
  })

  it('lista só os candidatos do tema, da maior nota para a menor (nota nula por último)', () => {
    const t = radar.criar_tema(tema_base)
    const outro = radar.criar_tema({ ...tema_base, nome: 'Outro' })
    const busca = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    radar.gravar_candidato(t.id, busca.id, candidato('A', { nota: 10 }))
    radar.gravar_candidato(t.id, busca.id, candidato('B', { nota: 80 }))
    radar.gravar_candidato(t.id, busca.id, candidato('C', { nota: null }))
    radar.gravar_candidato(outro.id, busca.id, candidato('D', { nota: 99 }))
    expect(radar.listar_candidatos(t.id).map((c) => c.canal_yt_id)).toEqual(['B', 'A', 'C'])
  })

  it('os completos vêm antes dos de dados parciais, cada grupo da maior nota para a menor', () => {
    const t = radar.criar_tema(tema_base)
    const busca = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    radar.gravar_candidato(t.id, busca.id, candidato('P100', { nota: 100, parcial: true }))
    radar.gravar_candidato(t.id, busca.id, candidato('C50', { nota: 50 }))
    radar.gravar_candidato(t.id, busca.id, candidato('P60', { nota: 60, parcial: true }))
    radar.gravar_candidato(t.id, busca.id, candidato('C90', { nota: 90 }))
    expect(radar.listar_candidatos(t.id).map((c) => c.canal_yt_id)).toEqual(['C90', 'C50', 'P100', 'P60'])
  })

  it('busca nova atualiza o candidato, guarda a anterior e mantém estado, triagem e referência', () => {
    const t = radar.criar_tema(tema_base)
    const b1 = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    const primeiro = radar.gravar_candidato(t.id, b1.id, candidato('UC1', { nota: 40, inscritos: 1000 }))
    radar.definir_estado_candidato(primeiro.id, 'descartado')
    const triagem = { veredito: 'sim' as const, tem_rosto: false, estilo: 'animação', motivo: 'Só ilustrações.' }
    radar.gravar_triagem(primeiro.id, triagem)

    relogio = 5000
    const b2 = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    const novo = radar.gravar_candidato(t.id, b2.id, candidato('UC1', { nota: 70, inscritos: 1500, idioma: 'en' }))

    expect(novo.id).toBe(primeiro.id)
    expect(novo).toMatchObject({ nota: 70, inscritos: 1500, estado: 'descartado', triagem, busca_id: b2.id, anterior: { nota: 40, inscritos: 1000, busca_id: b1.id }, criado_em: 1000, atualizado_em: 5000 })
    expect(radar.listar_candidatos(t.id)).toHaveLength(1)

    const terceiro = radar.gravar_candidato(t.id, b2.id, candidato('UC1', { nota: 75, inscritos: 1600 }))
    expect(terceiro.anterior).toEqual({ nota: 70, inscritos: 1500, busca_id: b2.id })
  })

  it('troca o estado e devolve o candidato atualizado; id desconhecido é 404', () => {
    const t = radar.criar_tema(tema_base)
    const busca = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    const c = radar.gravar_candidato(t.id, busca.id, candidato('UC1'))
    expect(radar.definir_estado_candidato(c.id, 'salvo').estado).toBe('salvo')
    expect(radar.obter_candidato(c.id)?.estado).toBe('salvo')
    esperar_erro(() => radar.definir_estado_candidato('nao-existe', 'salvo'), 404)
    esperar_erro(() => radar.gravar_triagem('nao-existe', { veredito: 'nao', tem_rosto: true, estilo: 'e', motivo: 'm' }), 404)
  })
})

describe('candidato estudado', () => {
  it('guarda a referência e passa para "referencia"; a referência apagada solta o vínculo e mantém o estado', () => {
    const t = radar.criar_tema(tema_base)
    const busca = radar.criar_busca(t.id, { termos: { pt: ['x'] }, fonte: 'api', custo_estimado: null })
    const c = radar.gravar_candidato(t.id, busca.id, candidato('UC1'))
    const referencia = criar_referencias({ banco: tmp.banco }).criar({ tipo: 'canal', url: 'https://www.youtube.com/channel/UC1', nome: 'Canal UC1' })
    expect(radar.vincular_referencia(c.id, referencia.id)).toMatchObject({ estado: 'referencia', referencia_id: referencia.id })
    esperar_erro(() => radar.vincular_referencia('nao-existe', referencia.id), 404)
    criar_referencias({ banco: tmp.banco }).excluir(referencia.id)
    expect(radar.obter_candidato(c.id)).toMatchObject({ estado: 'referencia', referencia_id: null })
  })
})

describe('buscas', () => {
  it('cria a busca pendente com a cópia dos termos e conclui com custo e painel', () => {
    const t = radar.criar_tema(tema_base)
    const busca = radar.criar_busca(t.id, { termos: { pt: ['a', 'b'] }, fonte: 'ytdlp', custo_estimado: { buscas: 2, unidades: 80 } })
    expect(busca).toMatchObject({ tema_id: t.id, termos: { pt: ['a', 'b'] }, fonte: 'ytdlp', estado: 'pendente', erro: null, custo_estimado: { buscas: 2, unidades: 80 }, custo_real: null, painel: null, parecer: null, criada_em: 1000, concluida_em: null })

    relogio = 9000
    const feita = radar.concluir_busca(busca.id, { estado: 'concluida', custo_real: { buscas: 2, unidades: 31 }, painel: { pt: { canais: 3 } } })
    expect(feita).toMatchObject({ estado: 'concluida', erro: null, custo_real: { buscas: 2, unidades: 31 }, painel: { pt: { canais: 3 } }, concluida_em: 9000 })
    expect(radar.obter_busca(busca.id)).toEqual(feita)
  })

  it('conclui com erro guardando a mensagem e lista da mais recente para a mais antiga', () => {
    const t = radar.criar_tema(tema_base)
    const a = radar.criar_busca(t.id, { termos: { pt: ['a'] }, fonte: 'api', custo_estimado: null })
    relogio = 2000
    const b = radar.criar_busca(t.id, { termos: { pt: ['a'] }, fonte: 'api', custo_estimado: null })
    const erro = radar.concluir_busca(b.id, { estado: 'erro', erro: 'Cota esgotada.', custo_real: { buscas: 1, unidades: 0 }, painel: null })
    expect(erro).toMatchObject({ estado: 'erro', erro: 'Cota esgotada.', painel: null })
    expect(radar.listar_buscas(t.id).map((x) => x.id)).toEqual([b.id, a.id])
    expect(radar.obter_busca('nao-existe')).toBeNull()
  })

  it('grava o painel recalculado sem mexer em estado, custo nem data de conclusão', () => {
    const t = radar.criar_tema(tema_base)
    const busca = radar.criar_busca(t.id, { termos: { pt: ['a'] }, fonte: 'api', custo_estimado: null })
    relogio = 5000
    radar.concluir_busca(busca.id, { estado: 'concluida', custo_real: { buscas: 1, unidades: 3 }, painel: { pt: { canais: 3 } } })
    relogio = 8000
    const nova = radar.gravar_painel(busca.id, { pt: { canais: 3, fatia_dark: 0.5 } })
    expect(nova).toMatchObject({ estado: 'concluida', custo_real: { buscas: 1, unidades: 3 }, painel: { pt: { canais: 3, fatia_dark: 0.5 } }, concluida_em: 5000 })
    esperar_erro(() => radar.gravar_painel('fantasma', {}), 404)
  })

  it('criar busca de tema inexistente é 404 e concluir busca inexistente também', () => {
    esperar_erro(() => radar.criar_busca('fantasma', { termos: {}, fonte: 'api', custo_estimado: null }), 404)
    esperar_erro(() => radar.concluir_busca('fantasma', { estado: 'erro', erro: 'x', custo_real: null, painel: null }), 404)
  })
})
