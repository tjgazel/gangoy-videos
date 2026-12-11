// imagem-real-por-cena · 2.3 · Rota de mídia: serve só arquivos de mídia dentro da pasta do projeto.
// Segurança: bloqueia `..`, caminhos absolutos, separador `\`, `:` e extensões fora da lista.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_cena, pasta_projeto } from '../../../backend/nucleo/caminhos'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

const PNG = Buffer.from('PNG_FALSO_ROTA_MIDIA')
const MP4 = Buffer.alloc(300, 7)

let dir: string
let workspace: string
let inst: InstanciaServidor
let porta: number
let projeto_id: string
let alias: string

// Requisição crua: o `fetch` normalizaria `/../` antes de enviar; aqui o caminho vai como está.
function pedir(
  caminho: string,
  cabecalhos: Record<string, string> = {},
): Promise<{ status: number; cabecalhos: http.IncomingHttpHeaders; corpo: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: porta, path: caminho, headers: cabecalhos }, (res) => {
      const partes: Buffer[] = []
      res.on('data', (p: Buffer) => partes.push(p))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, cabecalhos: res.headers, corpo: Buffer.concat(partes) }))
    })
    req.on('error', reject)
    req.end()
  })
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-midia-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  inst = criar_servidor({ caminho_banco: path.join(dir, 'gangoy.sqlite'), porta: 0, fonte_recursos: fonte_sem_gpu })
  await inst.iniciar()
  porta = inst.porta
  const base = `http://127.0.0.1:${porta}`
  const ws = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: workspace }),
  })
  expect(ws.status).toBe(200)
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Midia', num_cenas: 2, duracao_cena_s: 5, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  const corpo = (await res.json()) as { projeto: { id: string; alias: string } }
  projeto_id = corpo.projeto.id
  alias = corpo.projeto.alias
  mkdirSync(pasta_cena(workspace, alias, 1), { recursive: true })
  writeFileSync(path.join(pasta_cena(workspace, alias, 1), 'imagem.png'), PNG)
  writeFileSync(path.join(pasta_cena(workspace, alias, 1), 'video.mp4'), MP4)
  writeFileSync(path.join(pasta_cena(workspace, alias, 1), 'prompt.json'), '{}')
  writeFileSync(path.join(pasta_projeto(workspace, alias), 'gangoy.sqlite'), 'nao_e_midia')
  // episodio-editavel · legenda e áudio gravados ao lado do vídeo final.
  writeFileSync(path.join(pasta_projeto(workspace, alias), 'video_final.srt'), '1\n00:00:00,000 --> 00:00:01,000\nOlá\n')
  writeFileSync(path.join(pasta_projeto(workspace, alias), 'video_final.vtt'), 'WEBVTT\n')
  writeFileSync(path.join(pasta_projeto(workspace, alias), 'video_final.m4a'), 'm4a')
  // Arquivo fora da pasta do projeto, que nenhum ataque pode alcançar.
  mkdirSync(path.join(workspace, 'projetos', 'outro'), { recursive: true })
  writeFileSync(path.join(workspace, 'projetos', 'outro', 'x.png'), 'SEGREDO')
})

afterAll(async () => {
  await inst?.parar()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* já removido */ }
})

const url = (resto: string): string => `/api/midia/${projeto_id}/${resto}`

describe('rota de mídia', () => {
  it('200 com image/png, bytes iguais e Cache-Control: no-cache', async () => {
    const r = await pedir(url('cena_1/imagem.png'))
    expect(r.status).toBe(200)
    expect(r.cabecalhos['content-type']).toContain('image/png')
    expect(r.cabecalhos['cache-control']).toBe('no-cache')
    expect(r.corpo.equals(PNG)).toBe(true)
  })

  it.each([
    ['../outro/x.png', '..'],
    ['%2e%2e/outro/x.png', '%2e%2e'],
    ['cena_1/../../outro/x.png', '.. no meio'],
    ['C:/x.png', 'letra de unidade'],
    ['C%3A/x.png', 'dois-pontos codificado'],
    ['/etc/x.png', 'absoluto com barra extra'],
    ['%2Fetc/x.png', 'absoluto com barra codificada'],
    ['cena_1%5C..%5Cx.png', 'barra invertida codificada'],
    ['cena_1\\imagem.png','barra invertida crua'],
    ['cena_1/imagem.png%00', 'byte nulo'],
    ['./cena_1/imagem.png', 'ponto simples'],
  ])('400 para %s (%s)', async (resto) => {
    const r = await pedir(url(resto))
    expect(r.status).toBe(400)
    expect(r.corpo.toString()).not.toContain('SEGREDO')
    expect((JSON.parse(r.corpo.toString()) as { erro: string }).erro).toBeTruthy()
  })

  it('serve a legenda (.srt, .vtt) e o áudio (.m4a) do vídeo final com o tipo certo', async () => {
    const srt = await pedir(url('video_final.srt'))
    expect(srt.status).toBe(200)
    expect(srt.corpo.toString()).toContain('Olá')
    expect((await pedir(url('video_final.vtt'))).status).toBe(200)
    expect((await pedir(url('video_final.m4a'))).status).toBe(200)
  })

  it('415 para extensões fora da lista (sqlite, json)', async () => {
    expect((await pedir(url('gangoy.sqlite'))).status).toBe(415)
    expect((await pedir(url('cena_1/prompt.json'))).status).toBe(415)
  })

  it('404 para projeto ausente e para arquivo ausente', async () => {
    const r1 = await pedir('/api/midia/nao-existe/cena_1/imagem.png')
    expect(r1.status).toBe(404)
    expect((JSON.parse(r1.corpo.toString()) as { erro: string }).erro).toBeTruthy()
    expect((await pedir(url('cena_2/imagem.png'))).status).toBe(404)
  })

  it('Range em .mp4 devolve 206 com exatamente 100 bytes', async () => {
    const r = await pedir(url('cena_1/video.mp4'), { Range: 'bytes=0-99' })
    expect(r.status).toBe(206)
    expect(r.corpo.length).toBe(100)
    expect(r.cabecalhos['content-range']).toBe('bytes 0-99/300')
    expect(r.cabecalhos['content-type']).toContain('video/mp4')
  })
})
