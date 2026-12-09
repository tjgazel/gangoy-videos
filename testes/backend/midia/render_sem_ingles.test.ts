// tarefa 1.9 · O render que vai ao ComfyUI responde 409 quando falta o inglês (cena ou ficha).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { obter_projeto } from '../../../backend/projetos/projetos'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}
const TAMANHO = 64
const modelo: ModeloCatalogo = {
  id: 'ckpt_teste', nome: 'Checkpoint de teste', tipo: 'checkpoint', arquivo: 'ckpt_teste.safetensors',
  url: 'http://127.0.0.1:1/x', tamanho_bytes: TAMANHO, sha256: 'x',
}

let dir: string
let raiz: string
let workspace: string
let inst: InstanciaServidor
let base: string
let pid: string

const json = { 'Content-Type': 'application/json' }
const post = (rota: string) => fetch(`${base}${rota}`, { method: 'POST', headers: json, body: '{}' })
const contar_jobs = (): number =>
  (inst.banco.prepare("SELECT COUNT(*) AS n FROM jobs WHERE nome = 'render_imagem'").get() as { n: number }).n

async function preparar(): Promise<void> {
  const pasta = pasta_modelo(modelo, raiz)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, modelo.arquivo), Buffer.alloc(TAMANHO, 1))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    url_comfyui: 'http://127.0.0.1:1',
    deps_modelos: { raiz, catalogo: [modelo] },
    deps_video: {
      ffmpeg_binario: () => 'ffmpeg-falso',
      executar_ffmpeg: async (args) => { writeFileSync(args[args.length - 1], 'mp4-falso') },
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const r = await fetch(`${base}/api/workspace`, { method: 'PUT', headers: json, body: JSON.stringify({ caminho: workspace }) })
  expect(r.status).toBe(200)
  const rp = await fetch(`${base}/api/projetos`, { method: 'POST', headers: json, body: JSON.stringify({ titulo: 'Sem Ingles', modelo: 'm', num_cenas: 1, canal_id: await canal_padrao(base) }) })
  pid = ((await rp.json()) as { projeto: { id: string } }).projeto.id
  const rl = await fetch(`${base}/api/projetos/${pid}/personagens`, {
    method: 'POST', headers: json,
    body: JSON.stringify({ nome: 'Lia', descricao_visual: 'mulher ruiva com uma jaqueta verde' }),
  })
  expect(rl.status).toBe(201)
  inst.banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, episodio, descricao, prompt_visual, seed, criado_em) VALUES (?, ?, 1, 1, ?, ?, ?, ?)')
    .run('c1', pid, 'Lia caminha na praia', 'Lia walks along the beach at dawn', 'f'.repeat(20), Date.now())
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-si-'))
  raiz = path.join(dir, 'raiz')
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
})
afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function esperar_409(corpo: Record<string, string>): void {
  expect(corpo.erro).toContain('Preencha o prompt em inglês')
  expect(corpo.codigo).toBe('prompt_sem_ingles')
  expect(corpo.sugestao).toContain('Completar as traduções')
}

describe('render bloqueado sem o inglês', () => {
  it('ficha da personagem presente só em português → 409 e nenhum job', async () => {
    await preparar()
    for (const rota of [`/api/render/${pid}/cena/1`, `/api/render/${pid}`, `/api/projetos/${pid}/episodios/1/midia`]) {
      const res = await post(rota)
      expect(res.status, rota).toBe(409)
      const corpo = (await res.json()) as Record<string, string>
      esperar_409(corpo)
      expect(corpo.erro).toContain('Lia')
    }
    expect(contar_jobs()).toBe(0)
  })

  it('prompt da cena vazio → 409', async () => {
    await preparar()
    inst.banco.prepare("UPDATE cenas SET prompt_visual = '' WHERE projeto_id = ?").run(pid)
    const res = await post(`/api/render/${pid}/cena/1`)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toContain('cena 1')
  })

  it('com a ficha em inglês preenchida o render é aceito', async () => {
    await preparar()
    inst.banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE projeto_id = ?').run('red-haired woman in a green jacket', pid)
    const res = await post(`/api/render/${pid}/cena/1`)
    expect(res.status).toBe(202)
  })

  it('vídeo Ken Burns não é bloqueado; o de movimento é', async () => {
    await preparar()
    const projeto = obter_projeto(inst.banco, pid)!
    const pasta = pasta_cena(workspace, projeto.alias, 1)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'imagem.png'), 'PNG')
    expect((await post(`/api/render/${pid}/cena/1/video`)).status).toBe(202)
    expect((await post(`/api/render/${pid}/videos-pendentes`)).status).toBe(202)
    inst.banco.prepare("UPDATE projetos SET modo_video = 'movimento' WHERE id = ?").run(pid)
    for (const rota of [`/api/render/${pid}/cena/1/video`, `/api/render/${pid}/videos-pendentes`]) {
      const res = await post(rota)
      expect(res.status, rota).toBe(409)
      esperar_409((await res.json()) as Record<string, string>)
    }
  })
})
