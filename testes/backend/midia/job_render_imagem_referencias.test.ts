// referencias-visuais · 4.3 · Job render_imagem com referências: upload de cada referência, um `LoadImage`
// por referência no grafo e assinatura gravada igual à atual. ComfyUI falso: http.createServer real.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_render_imagem } from '../../../backend/midia/job_render_imagem'
import { enfileirar_imagem_cena } from '../../../backend/midia/enfileirar_midia'
import { assinatura_imagem_atual } from '../../../backend/midia/assinatura_cena'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_projeto, type Projeto } from '../../../backend/projetos/projetos'
import { criar_personagem } from '../../../backend/personagens/personagens'
import type { ExecutorJobs } from '../../../backend/fila/executor_jobs'
import { na_url, rodar_job } from '../../apoio/rodar_job'
import { canal_semente } from '../../apoio/canal_semente'

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

interface Fake { server: Server; url: string; uploads: string[]; grafos: Record<string, { class_type: string; inputs: Record<string, unknown> }>[] }

function criar_fake(): Promise<Fake> {
  const fake = { uploads: [], grafos: [] } as unknown as Fake
  return new Promise((resolve) => {
    fake.server = http.createServer((req, res) => {
      const pedacos: Buffer[] = []
      req.on('data', (c: Buffer) => pedacos.push(c))
      req.on('end', () => {
        const corpo = Buffer.concat(pedacos)
        if (req.method === 'POST' && req.url === '/upload/image') {
          fake.uploads.push(/filename="([^"]+)"/.exec(corpo.toString('latin1'))?.[1] ?? '')
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ name: 'x' }))
          return
        }
        if (req.method === 'POST' && req.url === '/prompt') {
          fake.grafos.push(JSON.parse(corpo.toString()).prompt)
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ prompt_id: 'ref-id' }))
          return
        }
        if (req.url === '/history/ref-id') {
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(
            JSON.stringify({ 'ref-id': { status: { completed: true, status_str: 'success' }, outputs: { '9': { images: [{ filename: 'c.png', subfolder: '', type: 'output' }] } } } }),
          )
          return
        }
        if (req.url?.startsWith('/view?')) {
          res.writeHead(200, { 'Content-Type': 'image/png' }).end(PNG_1X1)
          return
        }
        res.writeHead(404).end()
      })
    })
    fake.server.listen(0, '127.0.0.1', () => {
      fake.url = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`
      resolve(fake)
    })
  })
}

let dir_app: string
let workspace: string
let banco: DatabaseSync
let fake: Fake

beforeAll(async () => {
  fake = await criar_fake()
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-ri-ref-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-ri-ref-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  fake.server.close()
  rmSync(dir_app, { recursive: true, force: true })
  rmSync(workspace, { recursive: true, force: true })
})

function cenario(com_referencia: boolean) {
  const projeto = criar_projeto(banco, {
    canal_id: canal_semente(banco), titulo: `P ${Math.random().toString(36).slice(2, 8)}`, descricao: 't', resolucao: '720p',
    duracao_cena_s: 5, num_cenas: 1, modo_voz: 'personagens', voz_narrador: 'pf_dora',
  })
  const ana = criar_personagem(banco, projeto.id, { nome: 'Ana', descricao_visual: 'ruiva', voz: 'pf_ana' })
  banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('red hair', ana.id)
  banco.prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, presentes, seed, criado_em) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)')
    .run(`c-${projeto.id}`, projeto.id, 'Cena 1', 'Olá!', 'Ana', JSON.stringify(['Ana']), 'a'.repeat(16), Date.now())
  if (com_referencia) {
    banco.prepare('UPDATE personagens SET referencia_indice = 2, referencia_assinatura = ?, referencia_aprovada_em = ? WHERE id = ?').run('cand2', 777, ana.id)
    const pasta = path.join(workspace, 'projetos', projeto.alias, 'fichas', ana.id)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'referencia.png'), PNG_1X1)
  }
  return { projeto, ana }
}

// Enfileira por um executor falso e devolve os parâmetros que o job receberia.
function parametros_do_job(projeto: Projeto): Record<string, unknown> {
  let pedido: { parametros: Record<string, unknown> } | undefined
  const executor = { enfileirar: (p: { parametros: Record<string, unknown> }) => ((pedido = p), { id: 'j1' }) } as unknown as ExecutorJobs
  enfileirar_imagem_cena(banco, executor, projeto, 1, 'batch', workspace)
  return pedido!.parametros
}

const manipulador = () => na_url(fake.url, criar_manipulador_render_imagem({ relogio: relogio_real, banco }))
const loads = (g: Fake['grafos'][number]) => Object.values(g).filter((n) => n.class_type === 'LoadImage')

describe('render_imagem com referências', () => {
  it('enfileirar leva as referências aos parâmetros; sem referência, a lista não vai', () => {
    const { projeto, ana } = cenario(true)
    expect(parametros_do_job(projeto).referencias).toEqual([{ ficha_id: ana.id, nome: 'Ana', tipo: 'personagem', assinatura: 'cand2', aprovada_em: 777 }])
    expect(parametros_do_job(cenario(false).projeto).referencias ?? []).toEqual([])
  })

  it('envia cada referência (<alias>_ficha_<id>.png) e monta um LoadImage por referência; grava a assinatura atual', async () => {
    const { projeto, ana } = cenario(true)
    const antes = fake.uploads.length
    const job = await rodar_job(banco, 'render_imagem', manipulador(), parametros_do_job(projeto), { projeto_id: projeto.id })
    expect(job.status).toBe('concluido')
    expect(fake.uploads.slice(antes)).toEqual([`${projeto.alias}_ficha_${ana.id}.png`])
    const grafo = fake.grafos.at(-1)!
    expect(loads(grafo)).toHaveLength(1)
    expect(loads(grafo)[0].inputs.image).toBe(`gangoy/${projeto.alias}_ficha_${ana.id}.png`)
    const gravada = (banco.prepare('SELECT assinatura_imagem AS a FROM cenas WHERE projeto_id = ?').get(projeto.id) as { a: string }).a
    expect(gravada).toBe(assinatura_imagem_atual(banco, projeto, 1))
  })

  it('sem referência: nenhum upload e nenhum LoadImage', async () => {
    const { projeto } = cenario(false)
    const antes = fake.uploads.length
    const job = await rodar_job(banco, 'render_imagem', manipulador(), parametros_do_job(projeto), { projeto_id: projeto.id })
    expect(job.status).toBe('concluido')
    expect(fake.uploads.length).toBe(antes)
    expect(loads(fake.grafos.at(-1)!)).toHaveLength(0)
    const gravada = (banco.prepare('SELECT assinatura_imagem AS a FROM cenas WHERE projeto_id = ?').get(projeto.id) as { a: string }).a
    expect(gravada).toBe(assinatura_imagem_atual(banco, projeto, 1))
  })

  it('referência apagada do disco falha citando a ficha, sem enviar nada', async () => {
    const { projeto, ana } = cenario(true)
    rmSync(path.join(workspace, 'projetos', projeto.alias, 'fichas', ana.id), { recursive: true })
    const antes = { uploads: fake.uploads.length, grafos: fake.grafos.length }
    const job = await rodar_job(banco, 'render_imagem', manipulador(), parametros_do_job(projeto), { projeto_id: projeto.id })
    expect(job.status).toBe('erro')
    expect(job.mensagem).toContain('Ana')
    expect(job.sugestao).toBeTruthy()
    expect({ uploads: fake.uploads.length, grafos: fake.grafos.length }).toEqual(antes)
  })
})
