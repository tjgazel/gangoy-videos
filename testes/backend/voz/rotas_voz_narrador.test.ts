// vozes-das-referencias · 4.4 e 4.5 · Rotas da voz do narrador pelas referências (spec "Perfis disponíveis para a
// série", "Pedido da voz do narrador" e "Mesma voz em outra série do canal").
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_projeto, obter_projeto } from '../../../backend/projetos/projetos'
import { criar_referencias } from '../../../backend/referencias/referencias'
import { criar_formatos } from '../../../backend/formatos/formatos'
import { criar_vozes_locais } from '../../../backend/voz/vozes_locais'
import { gravar_medidas_voz, ler_medidas_voz } from '../../../backend/voz/medidas_voz'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'
import { dados_formato_padrao_teste, origem_campos_padrao_teste } from '../../apoio/formato_padrao'
import { esquema_job } from '../../../compartilhado/contratos/job'
import type { FichaVideo } from '../../../compartilhado/contratos/referencias'
import type { PerfilNarrador, RespostaNarradoresReferencias } from '../../../compartilhado/contratos/narrador'

const ctl = criar_manipulador_controlado()
const motor_falso = { async sintetizar() { throw new Error('não usado') }, encerrar() {} }
const perfil = (genero: PerfilNarrador['genero'] = 'masculino'): PerfilNarrador => ({
  genero, faixa_etaria: 'adulto', altura_hz: 110, variacao_st: 3, ppm_fala: 140, tom: 'sério', sotaque: 'brasileiro', timbre: Array.from({ length: 38 }, () => 1), trechos: 4,
})
const ficha = (narrador: PerfilNarrador | null): FichaVideo => ({
  medidos: { duracao_s: 300, planos: 10, duracao_media_plano_s: 3, cortes_por_minuto: 10, palavras_por_minuto: 150, idioma: 'pt', lufs: null, silencio_percentual: null, trilha_percentual: 30 },
  descritos: { estilo_visual: '', personagem_fixo: null, texto_na_tela: '', paleta: '', estrutura: '', gancho: null, primeira_virada: null, tom: '', transicoes: '' },
  fala_medida: true, licoes: [], como_reproduzir: '', quadros: [], narrador,
})

let dirs: string[] = []
let com_motor: InstanciaServidor
let sem_motor: InstanciaServidor
let contador = 0

async function servidor(pronto: boolean): Promise<InstanciaServidor> {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rota-vnarr-'))
  dirs.push(dir)
  const inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'), porta: 0,
    deps_voz_local: { motor: motor_falso, pronto: () => pronto, ffprobe: async () => 10, ffmpeg: async () => {} },
    manipuladores: { criar_voz_narrador: ctl.manipulador },
  })
  await inst.iniciar()
  return inst
}

interface Cenario { serie: string; ref: string; canal: string }
function cenario(inst: InstanciaServidor, narrador: PerfilNarrador | null = perfil(), idioma = 'pt', canal?: string): Cenario {
  const canal_id = canal ?? canal_semente(inst.banco, `Canal ${++contador}`)
  if (idioma !== 'pt') inst.banco.prepare('UPDATE canais SET idioma = ? WHERE id = ?').run(idioma, canal_id)
  const serie = criar_projeto(inst.banco, {
    titulo: `Série ${++contador}`, descricao: 'd', resolucao: '720p', duracao_cena_s: 5, num_cenas: 1,
    modo_voz: 'narrado', voz_narrador: 'pf_dora', canal_id,
  }).id
  const refs = criar_referencias({ banco: inst.banco })
  const ref = refs.criar({ tipo: 'canal', url: `https://www.youtube.com/@r${++contador}`, nome: `Ref ${contador}` }).id
  refs.gravar_videos(ref, [{ id: 'v1', titulo: 'V1', duracao_s: 60, views: 1, publicado_em: null }])
  refs.definir_idioma_se_nulo(ref, idioma)
  if (narrador) refs.gravar_ficha_video(ref, 'v1', ficha(narrador))
  inst.banco.prepare('INSERT INTO canal_referencias (canal_id, referencia_id) VALUES (?, ?)').run(canal_id, ref)
  return { serie, ref, canal: canal_id }
}

const url = (inst: InstanciaServidor, serie: string, fim: string) => `http://127.0.0.1:${inst.porta}/api/projetos/${serie}/${fim}`
const pedir = (inst: InstanciaServidor, serie: string, corpo: unknown, fim = 'voz-narrador') =>
  fetch(url(inst, serie, fim), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) })

beforeAll(async () => { com_motor = await servidor(true); sem_motor = await servidor(false) })
beforeEach(() => { com_motor.banco.prepare("DELETE FROM jobs").run() })
afterAll(async () => {
  await com_motor?.parar(); await sem_motor?.parar()
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
})

describe('GET /api/projetos/:id/narradores-referencias', () => {
  it('Referências do canal e do formato: os perfis de A e de B, uma vez cada', async () => {
    const c = cenario(com_motor)
    const refs = criar_referencias({ banco: com_motor.banco })
    const b = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@b', nome: 'B' }).id
    refs.gravar_videos(b, [{ id: 'b1', titulo: 'B1', duracao_s: 60, views: 1, publicado_em: null }])
    refs.gravar_ficha_video(b, 'b1', ficha(perfil('feminino')))
    const f = criar_formatos({ banco: com_motor.banco }).criar_de_referencias({ nome: 'F', descricao: '', referencias_ids: [c.ref, b], dados: dados_formato_padrao_teste(), origem_campos: origem_campos_padrao_teste() })
    com_motor.banco.prepare('UPDATE projetos SET formato_origem_id = ? WHERE id = ?').run(f.id, c.serie)
    const r = await fetch(url(com_motor, c.serie, 'narradores-referencias'))
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as RespostaNarradoresReferencias
    expect(corpo.perfis.map((p) => p.referencia_id).sort()).toEqual([c.ref, b].sort())
    expect(corpo).toMatchObject({ idioma: 'pt', vozes_do_canal: [], tem_audio_narrado: false })
    expect(JSON.stringify(corpo)).not.toContain('timbre')
  })

  it('Referência sem perfil: lista vazia; série inexistente: 404', async () => {
    const c = cenario(com_motor, null)
    expect(((await (await fetch(url(com_motor, c.serie, 'narradores-referencias'))).json()) as RespostaNarradoresReferencias).perfis).toEqual([])
    expect((await fetch(url(com_motor, 'nao-existe', 'narradores-referencias'))).status).toBe(404)
  })
})

describe('POST /api/projetos/:id/voz-narrador', () => {
  it('Pedido aceito: 202 com o job interativo e os parâmetros', async () => {
    const c = cenario(com_motor)
    const r = await pedir(com_motor, c.serie, { referencia_id: c.ref })
    expect(r.status).toBe(202)
    const job = esquema_job.parse(((await r.json()) as { job: unknown }).job)
    expect(job).toMatchObject({ nome: 'criar_voz_narrador', prioridade: 'interativo', referencia: `voz_narrador:${c.serie}` })
    const { parametros } = com_motor.banco.prepare('SELECT parametros FROM jobs WHERE id = ?').get(job.id) as { parametros: string }
    const p = JSON.parse(parametros)
    expect(p).toMatchObject({ projeto_id: c.serie, referencia_id: c.ref })
    expect(p).not.toHaveProperty('arquivo')
  })

  it('Gênero indefinido: 400 sem job; com genero "feminino" no pedido, 202', async () => {
    const c = cenario(com_motor, perfil(null))
    const r = await pedir(com_motor, c.serie, { referencia_id: c.ref })
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/gênero/i)
    expect((com_motor.banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n).toBe(0)
    expect((await pedir(com_motor, c.serie, { referencia_id: c.ref, genero: 'feminino' })).status).toBe(202)
  })

  it('Pedidos inválidos: referência fora da série, sem perfil, gênero e sotaque fora do idioma do canal', async () => {
    const c = cenario(com_motor)
    const outra = cenario(com_motor)
    const sem_perfil = cenario(com_motor, null)
    expect((await pedir(com_motor, c.serie, { referencia_id: outra.ref })).status).toBe(400)
    expect((await pedir(com_motor, sem_perfil.serie, { referencia_id: sem_perfil.ref })).status).toBe(400)
    expect((await pedir(com_motor, c.serie, {})).status).toBe(400)
    expect((await pedir(com_motor, c.serie, { referencia_id: c.ref, genero: 'x' })).status).toBe(400)
    const r = await pedir(com_motor, c.serie, { referencia_id: c.ref, sotaque: 'americano' })
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/sotaque/i)
    expect((com_motor.banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n).toBe(0)
    expect((await pedir(com_motor, c.serie, { referencia_id: c.ref, sotaque: 'europeu', faixa_etaria: 'idoso' })).status).toBe(202)
    const en = cenario(com_motor, perfil(), 'en')
    expect((await pedir(com_motor, en.serie, { referencia_id: en.ref, sotaque: 'britanico' })).status).toBe(202)
  })

  it('Pedido repetido com o job ativo: 409; sem o VoxCPM2 pronto: 503; nenhum job novo', async () => {
    const c = cenario(com_motor)
    expect((await pedir(com_motor, c.serie, { referencia_id: c.ref })).status).toBe(202)
    const r2 = await pedir(com_motor, c.serie, { referencia_id: c.ref })
    expect(r2.status).toBe(409)
    expect(((await r2.json()) as { erro: string }).erro).toMatch(/voz/i)
    expect((com_motor.banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n).toBe(1)
    const s = cenario(sem_motor)
    const r3 = await pedir(sem_motor, s.serie, { referencia_id: s.ref })
    expect(r3.status).toBe(503)
    expect((sem_motor.banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n).toBe(0)
  })

  it('Série inexistente: 404', async () => {
    expect((await pedir(com_motor, 'nao-existe', { referencia_id: 'x' })).status).toBe(404)
  })
})

describe('POST /api/projetos/:id/voz-narrador/copiar', () => {
  const vozes = (inst: InstanciaServidor) => criar_vozes_locais({ banco: inst.banco, workspace: dirs[0]!, ffprobe: async () => 10, ffmpeg: async () => {} })
  function voz_do_narrador(inst: InstanciaServidor, serie: string, semente = 77) {
    const v = vozes(inst).criar_desenhada({ nome: `Narrador · ${serie}`, genero: 'masculino', faixa_etaria: 'adulto', descricao: 'A Brazilian man, narrator', semente, projeto_id: serie, idioma: 'pt' })
    inst.banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run(v.voz_id, serie)
    return v
  }

  it('Cópia idêntica: a série B ganha voz própria com a mesma descrição, semente e medidas, e ela vira o narrador', async () => {
    const a = cenario(com_motor)
    const b = cenario(com_motor, perfil(), 'pt', a.canal)
    const va = voz_do_narrador(com_motor, a.serie)
    const medidas = { f0_mediana_hz: 110, mfcc: Array.from({ length: 38 }, (_, i) => i), duracao_s: 3 }
    gravar_medidas_voz(com_motor.banco, va.id, medidas)
    const lista = (await (await fetch(url(com_motor, b.serie, 'narradores-referencias'))).json()) as RespostaNarradoresReferencias
    expect(lista.vozes_do_canal.map((v) => v.id)).toEqual([va.id])
    const r = await pedir(com_motor, b.serie, { voz_id: va.voz_id }, 'voz-narrador/copiar')
    expect(r.status).toBe(201)
    const { voz } = (await r.json()) as { voz: { id: string; voz_id: string; descricao: string; semente: number; projeto_id: string; tipo: string } }
    expect(voz).toMatchObject({ descricao: va.descricao, semente: 77, projeto_id: b.serie, tipo: 'desenhada' })
    expect(voz.id).not.toBe(va.id)
    expect(obter_projeto(com_motor.banco, b.serie)!.voz_narrador).toBe(voz.voz_id)
    expect(obter_projeto(com_motor.banco, a.serie)!.voz_narrador).toBe(va.voz_id)
    expect(ler_medidas_voz(com_motor.banco, voz.id)).toEqual(medidas)
  })

  it('Voz de outro canal, voz comum ou pedido sem voz: 400 e nada é criado', async () => {
    const a = cenario(com_motor)
    const b = cenario(com_motor)
    const va = voz_do_narrador(com_motor, a.serie)
    const antes = (com_motor.banco.prepare('SELECT COUNT(*) AS n FROM vozes_locais').get() as { n: number }).n
    for (const corpo of [{ voz_id: va.voz_id }, { voz_id: 'voxcpm/padrao-adulto_m1' }, { voz_id: 'nao-existe' }, {}]) {
      const r = await pedir(com_motor, b.serie, corpo, 'voz-narrador/copiar')
      expect(r.status).toBe(400)
      expect(((await r.json()) as { erro: string }).erro).toMatch(/voz/i)
    }
    expect((com_motor.banco.prepare('SELECT COUNT(*) AS n FROM vozes_locais').get() as { n: number }).n).toBe(antes)
    expect(obter_projeto(com_motor.banco, b.serie)!.voz_narrador).toBe('pf_dora')
  })

  it('Série inexistente: 404', async () => {
    expect((await pedir(com_motor, 'nao-existe', { voz_id: 'x' }, 'voz-narrador/copiar')).status).toBe(404)
  })
})
