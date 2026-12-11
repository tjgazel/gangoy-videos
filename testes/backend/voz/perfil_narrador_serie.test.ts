// vozes-das-referencias · 4.2 · Perfis, timbres a evitar e vozes do canal de uma série (design D8; spec "Perfis
// disponíveis para a série").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_referencias, type Referencias } from '../../../backend/referencias/referencias'
import { criar_formatos } from '../../../backend/formatos/formatos'
import { criar_vozes_locais, type VozesLocais } from '../../../backend/voz/vozes_locais'
import { perfis_da_serie, timbres_a_evitar, vozes_do_canal } from '../../../backend/voz/perfil_narrador_serie'
import { dados_formato_padrao_teste, origem_campos_padrao_teste } from '../../apoio/formato_padrao'
import type { FichaVideo } from '../../../compartilhado/contratos/referencias'
import type { PerfilNarrador } from '../../../compartilhado/contratos/narrador'

const perfil = (altura: number, timbre: number[] | null = Array.from({ length: 38 }, () => 1)): PerfilNarrador => ({
  genero: 'masculino', faixa_etaria: 'adulto', altura_hz: altura, variacao_st: 3, ppm_fala: 150, tom: 'sério', sotaque: 'brasileiro', timbre, trechos: 4,
})
const ficha = (narrador: PerfilNarrador | null): FichaVideo => ({
  medidos: { duracao_s: 300, planos: 10, duracao_media_plano_s: 3, cortes_por_minuto: 10, palavras_por_minuto: 150, idioma: 'pt', lufs: null, silencio_percentual: null, trilha_percentual: 30 },
  descritos: { estilo_visual: '', personagem_fixo: null, texto_na_tela: '', paleta: '', estrutura: '', gancho: null, primeira_virada: null, tom: '', transicoes: '' },
  fala_medida: true, licoes: [], como_reproduzir: '', quadros: [], narrador,
})

let tmp: BancoTemporario
let refs: Referencias
let workspace: string
let vozes: VozesLocais
let canal: string
let serie: string

function referencia(nome: string, narrador: PerfilNarrador | null, idioma: string | null = 'pt'): string {
  const id = refs.criar({ tipo: 'canal', url: `https://www.youtube.com/@${nome}`, nome }).id
  refs.gravar_videos(id, [{ id: `${nome}1`, titulo: `Vídeo ${nome}`, duracao_s: 60, views: 1, publicado_em: null }])
  if (idioma) refs.definir_idioma_se_nulo(id, idioma)
  if (narrador) refs.gravar_ficha_video(id, `${nome}1`, ficha(narrador))
  return id
}
const ligar_canal = (ref: string) => tmp.banco.prepare('INSERT INTO canal_referencias (canal_id, referencia_id) VALUES (?, ?)').run(canal, ref)
function formato_de(ids: string[]): void {
  const f = criar_formatos({ banco: tmp.banco }).criar_de_referencias({ nome: 'F', descricao: '', referencias_ids: ids, dados: dados_formato_padrao_teste(), origem_campos: origem_campos_padrao_teste() })
  tmp.banco.prepare('UPDATE projetos SET formato_origem_id = ? WHERE id = ?').run(f.id, serie)
}

beforeEach(() => {
  tmp = banco_temporario()
  refs = criar_referencias({ banco: tmp.banco })
  canal = canal_semente(tmp.banco)
  serie = projeto_de_teste(tmp.banco, 1, canal)
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-perfil-serie-'))
  let n = 0
  vozes = criar_vozes_locais({ banco: tmp.banco, workspace, ffprobe: async () => 10, ffmpeg: async () => {}, gerar_id: () => `v${++n}` })
})
afterEach(() => { tmp.fechar(); rmSync(workspace, { recursive: true, force: true }) })

describe('perfis_da_serie', () => {
  it('Referências do canal e do formato: os perfis de A e de B, uma vez cada', () => {
    const a = referencia('a', perfil(100))
    const b = referencia('b', perfil(200))
    ligar_canal(a)
    formato_de([a, b])
    const lista = perfis_da_serie(tmp.banco, serie)
    expect(lista.map((p) => p.referencia_id).sort()).toEqual([a, b].sort())
    expect(lista[0]).toMatchObject({ referencia_nome: expect.any(String), idioma: 'pt', perfil: { genero: 'masculino', videos: 1 } })
    expect(lista[0].perfil).not.toHaveProperty('timbre')
  })

  it('Referência sem perfil: lista vazia', () => {
    ligar_canal(referencia('a', null))
    expect(perfis_da_serie(tmp.banco, serie)).toEqual([])
  })
})

describe('timbres_a_evitar', () => {
  it('traz o timbre de cada vídeo com perfil, de todas as referências da série; sem timbre fica de fora', () => {
    const a = referencia('a', perfil(100))
    const b = referencia('b', perfil(200, null))
    ligar_canal(a); ligar_canal(b)
    const t = timbres_a_evitar(tmp.banco, serie)
    expect(t).toHaveLength(1)
    expect(t[0].mfcc).toHaveLength(38)
    expect(t[0].nome).toContain('a')
  })
})

describe('vozes_do_canal', () => {
  it('traz a voz desenhada de narrador de outra série do mesmo canal, e só ela', () => {
    const outra = projeto_de_teste(tmp.banco, 1, canal)
    const de_outro_canal = projeto_de_teste(tmp.banco, 1, canal_semente(tmp.banco, 'Outro'))
    const v = vozes.criar_desenhada({ nome: 'Narrador · A', genero: 'masculino', faixa_etaria: 'adulto', descricao: 'd', semente: 7, projeto_id: outra, idioma: 'pt' })
    const w = vozes.criar_desenhada({ nome: 'Narrador · C', genero: 'masculino', faixa_etaria: 'adulto', descricao: 'd', semente: 8, projeto_id: de_outro_canal, idioma: 'pt' })
    const propria = vozes.criar_desenhada({ nome: 'Narrador · P', genero: 'masculino', faixa_etaria: 'adulto', descricao: 'd', semente: 9, projeto_id: serie, idioma: 'pt' })
    const solta = vozes.criar_desenhada({ nome: 'Solta', genero: 'masculino', faixa_etaria: 'adulto', descricao: 'd', semente: 10, projeto_id: outra, idioma: 'pt' })
    const atualiza = tmp.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?')
    atualiza.run(v.voz_id, outra); atualiza.run(w.voz_id, de_outro_canal); atualiza.run(propria.voz_id, serie)
    void solta
    const lista = vozes_do_canal(tmp.banco, serie)
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ id: v.id, voz_id: v.voz_id, nome: 'Narrador · A', serie_id: outra, descricao: 'd', semente: 7, genero: 'masculino' })
  })

  it('Voz sem dono (série apagada) deixa de ser narrador de outra série', () => {
    const outra = projeto_de_teste(tmp.banco, 1, canal)
    const v = vozes.criar_desenhada({ nome: 'Narrador · A', genero: 'masculino', faixa_etaria: 'adulto', descricao: 'd', semente: 7, projeto_id: outra, idioma: 'pt' })
    tmp.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run(v.voz_id, outra)
    tmp.banco.prepare('UPDATE vozes_locais SET projeto_id = NULL WHERE id = ?').run(v.id)
    expect(vozes_do_canal(tmp.banco, serie)).toEqual([])
  })
})
