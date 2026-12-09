// movimento-real-comfyui · 2.3 (D11) · Rotas de pacotes de movimento, com servidor HTTP fake.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { CATALOGO, pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { esquema_lista_pacotes_movimento } from '../../../compartilhado/contratos/movimento'
import { esquema_modelo_progresso } from '../../../compartilhado/contratos/modelos'

const CONTEUDO = Buffer.alloc(20 * 1024, 9)
const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

let dir: string
let raiz: string
let fake: http.Server
let requisicoes: string[]
let catalogo: ModeloCatalogo[]
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-movimento-'))
  raiz = path.join(dir, 'raiz')
  requisicoes = []
  fake = http.createServer((req, res) => {
    requisicoes.push(req.url ?? '')
    res.writeHead(200, { 'content-length': CONTEUDO.length })
    res.end(CONTEUDO)
  })
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', r))
  const porta = (fake.address() as { port: number }).port
  const sha = createHash('sha256').update(CONTEUDO).digest('hex')
  // Mesmos ids/arquivos do catálogo real, com tamanho pequeno e URL do fake.
  catalogo = CATALOGO.map((m) => ({ ...m, url: `http://127.0.0.1:${porta}/${m.id}`, tamanho_bytes: CONTEUDO.length, sha256: sha }))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    deps_modelos: { raiz, catalogo, espaco_livre: async () => 1e12, intervalo_ms: 0 },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst.parar()
  fake.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

function instalar_arquivo(id: string): void {
  const m = catalogo.find((c) => c.id === id)!
  const pasta = pasta_modelo(m, raiz)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, m.arquivo), CONTEUDO)
}

async function pacote_de(id: string) {
  const corpo = esquema_lista_pacotes_movimento.parse(await (await fetch(`${base}/api/movimento/pacotes`)).json())
  return corpo.pacotes.find((p) => p.id === id)!
}

describe('rotas de movimento', () => {
  it('GET lista ltx e wan, ausentes, no esquema zod', async () => {
    const corpo = esquema_lista_pacotes_movimento.parse(await (await fetch(`${base}/api/movimento/pacotes`)).json())
    expect(corpo.pacotes.map((p) => p.id)).toEqual(['ltx', 'wan'])
    expect(corpo.pacotes[0].estado).toBe('ausente')
    expect(corpo.pacotes[1].arquivos).toHaveLength(3)
    expect(corpo.pacotes[1].faltam_bytes).toBe(3 * CONTEUDO.length)
  })

  it('POST em id desconhecido devolve 404', async () => {
    const res = await fetch(`${base}/api/movimento/pacotes/xyz/instalar`, { method: 'POST' })
    expect(res.status).toBe(404)
  })

  it('pacote instalado devolve 200 sem baixar', async () => {
    instalar_arquivo('ltx_distilled_0_9_6')
    instalar_arquivo('ltx_t5xxl_fp8')
    const res = await fetch(`${base}/api/movimento/pacotes/ltx/instalar`, { method: 'POST' })
    expect(res.status).toBe(200)
    expect(requisicoes).toHaveLength(0)
  })

  it('instalar baixa só o que falta: 202, uma requisição e o pacote termina instalado', async () => {
    instalar_arquivo('ltx_distilled_0_9_6')
    const eventos: string[] = []
    const concluido = new Promise<void>((resolve) => {
      const cancelar = inst.barramento.assinar((tipo, dados) => {
        if (tipo !== 'modelo_progresso') return
        const ev = esquema_modelo_progresso.parse(dados)
        if (ev.fase === 'concluido') { eventos.push(ev.id); cancelar(); resolve() }
      })
    })
    const res = await fetch(`${base}/api/movimento/pacotes/ltx/instalar`, { method: 'POST' })
    expect(res.status).toBe(202)
    expect(await res.json()).toEqual({ id: 'ltx', estado: 'baixando' })
    await concluido
    expect(eventos).toEqual(['ltx_t5xxl_fp8'])
    expect(requisicoes).toEqual(['/ltx_t5xxl_fp8'])
    await vi.waitFor(async () => expect((await pacote_de('ltx')).estado).toBe('instalado'))
  })
})
