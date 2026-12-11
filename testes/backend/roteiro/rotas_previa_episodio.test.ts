// episodio-editavel · 1.6 · Prévia do episódio: URLs de mídia e legendas relativas a cada cena.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { montar_legendas, para_srt } from '../../../backend/montagem/legenda'
import { canal_padrao } from '../../apoio/canal_padrao'

let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-previa-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    sondar: async () => 9,
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: workspace }),
  })
  expect(res.status).toBe(200)
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

const FALA_LONGA =
  'Era uma vez um velho marinheiro que vivia à beira do mar e contava histórias para todas as crianças da vila inteira, sempre ao entardecer.'

async function criar_projeto(falas: string[]): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto Prévia', num_cenas: falas.length, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  const { projeto } = (await res.json()) as { projeto: { id: string; alias: string } }
  const insere = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em, episodio, duracao_s) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  falas.forEach((fala, i) => insere.run(`cena-${projeto.id}-${i + 1}`, projeto.id, i + 1, `desc ${i + 1}`, fala, 'narrador', '1', Date.now(), 1, 5))
  return projeto
}

function wav(segundos: number): Buffer {
  const taxa = 8000
  const dados = Buffer.alloc(taxa * segundos)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0, 'ascii')
  h.writeUInt32LE(36 + dados.length, 4)
  h.write('WAVEfmt ', 8, 'ascii')
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(taxa, 24)
  h.writeUInt32LE(taxa, 28)
  h.writeUInt16LE(1, 32)
  h.writeUInt16LE(8, 34)
  h.write('data', 36, 'ascii')
  h.writeUInt32LE(dados.length, 40)
  return Buffer.concat([h, dados])
}

function gravar(alias: string, ordem: number, arquivo: string, conteudo: Buffer | string = 'x'): void {
  const pasta = pasta_cena(workspace, alias, ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, arquivo), conteudo)
}

interface Previa { cenas: Array<{ ordem: number; duracao_s: number; video_url: string | null; imagem_url: string | null; audio_url: string | null; legendas: Array<{ inicio: number; fim: number; texto: string }> }> }

async function previa(id: string, n = 1): Promise<Response> {
  return fetch(`${base}/api/projetos/${id}/episodios/${n}/previa`)
}

describe('episodio-editavel 1.6 — prévia do episódio', () => {
  it('Fala longa em duas legendas', async () => {
    const p = await criar_projeto(['fala curta', FALA_LONGA])
    gravar(p.alias, 2, 'video.mp4')
    gravar(p.alias, 2, 'audio.wav', wav(9))
    const res = await previa(p.id)
    expect(res.status).toBe(200)
    const { cenas } = (await res.json()) as Previa
    expect(cenas.map((c) => c.ordem)).toEqual([1, 2])
    const c2 = cenas[1]
    expect(c2.legendas).toHaveLength(2)
    expect(c2.legendas[0].inicio).toBe(0)
    expect(c2.legendas[0].fim).toBeCloseTo(c2.legendas[1].inicio, 6)
    expect(c2.legendas[1].fim).toBeCloseTo(9, 6)
    const esperado = montar_legendas([{ inicio_s: 0, duracao_audio_s: 9, duracao_clipe_s: 9, texto: FALA_LONGA }])
    expect(c2.legendas).toEqual(esperado.map((l) => ({ inicio: l.inicio_s, fim: l.fim_s, texto: l.linhas.join('\n') })))
    expect(para_srt(esperado)).toContain('00:00:00,000 -->')
  })

  it('Legenda pelo tempo das palavras (narracao-primeiro 4.6)', async () => {
    const p = await criar_projeto(['fala curta', 'A guerra começou em agosto.'])
    gravar(p.alias, 2, 'audio.wav', wav(3))
    const palavras = [
      { texto: 'A', inicio: 0.1, fim: 0.3 },
      { texto: 'guerra', inicio: 0.4, fim: 0.9 },
      { texto: 'começou', inicio: 1.0, fim: 1.5 },
      { texto: 'em', inicio: 1.6, fim: 1.8 },
      { texto: 'agosto.', inicio: 2.0, fim: 2.6 },
    ]
    inst.banco
      .prepare("UPDATE cenas SET assinatura_voz = 'v2', voz_palavras = ?, voz_palavras_assinatura = 'v2' WHERE projeto_id = ? AND ordem = 2")
      .run(JSON.stringify(palavras), p.id)
    const { cenas } = (await (await previa(p.id)).json()) as Previa
    expect(cenas[1].legendas).toEqual([
      { inicio: 0.1, fim: 1.8, texto: 'A guerra começou em' },
      { inicio: 2.0, fim: 2.6, texto: 'agosto.' },
    ])
    // palavras de outra assinatura de voz (desatualizadas) caem na regra antiga
    inst.banco.prepare("UPDATE cenas SET voz_palavras_assinatura = 'velha' WHERE projeto_id = ? AND ordem = 2").run(p.id)
    const antiga = (await (await previa(p.id)).json()) as Previa
    expect(antiga.cenas[1].legendas).toHaveLength(1)
    expect(antiga.cenas[1].legendas[0].fim).toBeCloseTo(3, 6)
  })

  it('URLs presentes quando os arquivos existem', async () => {
    const p = await criar_projeto(['fala'])
    for (const a of ['video.mp4', 'imagem.png']) gravar(p.alias, 1, a)
    gravar(p.alias, 1, 'audio.wav', wav(2))
    const { cenas } = (await (await previa(p.id)).json()) as Previa
    const id = encodeURIComponent(p.id)
    expect(cenas[0]).toMatchObject({
      duracao_s: 9,
      video_url: `/api/midia/${id}/cena_1/video.mp4`,
      imagem_url: `/api/midia/${id}/cena_1/imagem.png`,
      audio_url: `/api/midia/${id}/cena_1/audio.wav`,
    })
  })

  it('cena sem mídia: URLs nulas e legendas vazias', async () => {
    const p = await criar_projeto(['fala'])
    const { cenas } = (await (await previa(p.id)).json()) as Previa
    expect(cenas[0]).toEqual({ ordem: 1, duracao_s: 5, video_url: null, imagem_url: null, audio_url: null, legendas: [] })
  })

  it('404 para projeto ou episódio inexistente', async () => {
    const p = await criar_projeto(['fala'])
    expect((await previa('nao-existe')).status).toBe(404)
    expect((await previa(p.id, 7)).status).toBe(404)
  })
})
