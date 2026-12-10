// narracao-primeiro · 6.5 · Rota POST /api/exportar/:id: recusa (422 com `problemas`, sem job) sem linha do tempo,
// com ela desatualizada ou com arquivo citado faltando; 202 quando tudo está pronto (export-video).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_cena, pasta_projeto } from '../../../backend/nucleo/caminhos'
import { criar_manipulador_exportar } from '../../../backend/montagem/job_exportar'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { criar_ambiente, criar_projeto_com_cenas, type Ambiente, type CenaFalsa } from '../../apoio/projeto_com_narracao'
import { ffmpeg_fake, renderizador_fake, type Registro } from '../../apoio/exportar_fakes'

let amb: Ambiente
let registro: Registro
beforeEach(async () => {
  registro = { render: [], ffmpeg: [] }
  amb = await criar_ambiente({
    manipuladores: { exportar: criar_manipulador_exportar({ renderizar: renderizador_fake(registro), ffmpeg: ffmpeg_fake(registro), sondar: async () => 4 }) },
  })
})
afterEach(async () => { await amb.parar() })

const P = (...t: string[]) => t.map((texto, i) => ({ texto, inicio: i * 0.8, fim: i * 0.8 + 0.7 }))
const completa = (n: number): CenaFalsa => ({ fala: `Fala ${n}.`, audio_s: 2, palavras: P('Fala', `${n}.`), imagem: true })
const jobs_exportar = () => listar_jobs(amb.inst.banco).filter((j) => j.nome === 'exportar')

const montar = (id: string, n = 1) => fetch(`${amb.base}/api/projetos/${id}/episodios/${n}/linha-do-tempo`, { method: 'POST' })
const exportar = (id: string, corpo?: unknown) =>
  fetch(`${amb.base}/api/exportar/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
type Erro = { erro: string; sugestao: string; problemas: Array<{ campo: string; mensagem: string }> }

describe('narracao-primeiro 6.5 — rota de exportação', () => {
  it('Sem linha do tempo: 422 em pt-BR pedindo para montar e nenhum job', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    const res = await exportar(p.id)
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as Erro
    expect(corpo.erro).toContain('linha do tempo')
    expect(corpo.sugestao).toContain('Montar linha do tempo')
    expect(corpo.problemas).toEqual([{ campo: 'linha_do_tempo', mensagem: 'ainda não foi montada' }])
    expect(jobs_exportar()).toHaveLength(0)
  })

  it('Linha do tempo desatualizada (voz de uma cena mudou): 422 citando a linha e nenhum job', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    expect((await montar(p.id)).status).toBe(200)
    amb.inst.banco.prepare("UPDATE cenas SET assinatura_voz = 'voz-nova' WHERE projeto_id = ? AND ordem = 2").run(p.id)
    const res = await exportar(p.id)
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as Erro
    expect(corpo.erro).toBe('A linha do tempo do episódio 1 está desatualizada.')
    expect(corpo.sugestao).toContain('Montar linha do tempo')
    expect(corpo.problemas).toEqual([{ campo: 'linha_do_tempo', mensagem: 'está desatualizada' }])
    expect(jobs_exportar()).toHaveLength(0)
  })

  it('Arquivo citado faltando: 422 e problemas cita a cena e o arquivo', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    expect((await montar(p.id)).status).toBe(200)
    rmSync(path.join(pasta_cena(amb.workspace, p.alias, 2), 'audio.wav'))
    const res = await exportar(p.id)
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as Erro
    expect(corpo.problemas).toContainEqual({ campo: 'cena_2', mensagem: 'sem audio.wav' })
    expect(corpo.erro).toContain('cena_2')
    expect(jobs_exportar()).toHaveLength(0)
  })

  it('Pronto: 202 com referência export:<id>:final, linha nos parâmetros e job concluído com o final gravado', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    const montada = (await (await montar(p.id)).json()) as { linha_do_tempo: unknown }
    const res = await exportar(p.id)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs).toEqual([{ id: expect.any(String), referencia: `export:${p.id}:final` }])
    const parametros = JSON.parse(jobs_exportar()[0].parametros as string)
    expect(Object.keys(parametros).sort()).toEqual(['alias', 'linha_do_tempo', 'workspace'])
    expect(parametros.linha_do_tempo).toEqual(montada.linha_do_tempo)
    const [job] = await aguardar_jobs(amb.inst, corpo.jobs)
    expect(job.status, String(job.mensagem)).toBe('concluido')
    const pasta = pasta_projeto(amb.workspace, p.alias)
    expect(existsSync(path.join(pasta, 'video_final.mp4'))).toBe(true)
    expect(JSON.parse(readFileSync(path.join(pasta, 'video_final.json'), 'utf8'))).toMatchObject({ lufs: -14.2 })
  })

  it('Projeto inexistente: 404', async () => {
    expect((await exportar('nao-existe')).status).toBe(404)
  })

  it('pedido inválido: 400', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1)])
    expect((await exportar(p.id, { episodio: 0 })).status).toBe(400)
  })
})

// voz-exclusiva-personagem · 3.1 · Exportação bloqueada sem voz (spec voz-tts).
describe('voz-exclusiva-personagem 3.1 — exportação sem voz de personagem', () => {
  it('Rui sem voz no modo personagens: 409 citando Rui e nenhum job; com voz: 202', async () => {
    const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2)])
    expect((await montar(p.id)).status).toBe(200)
    amb.inst.banco.prepare("UPDATE projetos SET modo_voz = 'personagens' WHERE id = ?").run(p.id)
    criar_personagem(amb.inst.banco, p.id, { nome: 'Rui', descricao_visual: 'menino' })
    const res = await exportar(p.id)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toBe('Falta voz para: Rui.')
    expect(corpo.sugestao).toContain('Personagens')
    expect(jobs_exportar()).toHaveLength(0)

    amb.inst.banco.prepare("UPDATE personagens SET voz = 'voz_rui' WHERE projeto_id = ?").run(p.id)
    const ok = await exportar(p.id)
    expect(ok.status).toBe(202)
    await aguardar_jobs(amb.inst, ((await ok.json()) as RespostaJobs).jobs)
  })
})
