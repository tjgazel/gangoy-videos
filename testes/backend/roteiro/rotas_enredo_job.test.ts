// projetos-e-cast · 3.5b/3.5c · D-7 · `POST gerar-enredo` responde 202 com o job
// `enredo:<id>:final` (sem esperar o Ollama) e a etapa `roteiro` da pipeline acompanha o job.
// O Ollama é um servidor HTTP fake: o modelo escolhe a resposta (válida, inválida ou pendurada).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { definir_modelo_de_teste } from '../../apoio/auxiliar_enredo'
import { definir_config } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_job, listar_jobs, marcar_executando, obter_job } from '../../../backend/fila/fila_jobs'
import { criar_executor } from '../../../backend/fila/executor_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { calcular_pipeline } from '../../../backend/projetos/servico_estado_projeto'
import { aguardar_cadeia_enredo, projeto_de_teste, resposta_fake_em_fases } from '../../apoio/auxiliar_enredo'
import { canal_padrao } from '../../apoio/canal_padrao'

interface OllamaFake {
  server: Server
  url: string
  // Respostas penduradas (modelo-pendurado): soltar(true) responde válido, soltar(false) inválido.
  soltar: (valido: boolean) => void
  pendurados: () => number
  // 1.5: corpos dos pedidos recebidos (o prompt chega aqui).
  recebidos: string[]
}

const RESPOSTA_VALIDA = {
  ok: true,
  enredo: 'Enredo do teste de rotas.',
  cenas: [
    { ordem: 1, descricao: 'Cena 1', texto_fala: 'Fala 1.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 4 },
    { ordem: 2, descricao: 'Cena 2', texto_fala: 'Fala 2.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
  ],
}

function criar_ollama_fake(): Promise<OllamaFake> {
  const esperando: http.ServerResponse[] = []
  const recebidos: string[] = []
  // episodios-e-documento · 4.4 · enredo em cadeia: o corpo do pedido decide a fase (plano ou cenas).
  const corpos = new WeakMap<http.ServerResponse, string>()
  const responder = (res: http.ServerResponse, conteudo: Record<string, unknown>): void => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(resposta_fake_em_fases(corpos.get(res) ?? '', conteudo)) } }))
  }
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/api/chat') {
        res.writeHead(404).end()
        return
      }
      let body = ''
      req.on('data', (chunk: string) => { body += chunk })
      req.on('end', () => {
        let modelo = ''
        try { modelo = (JSON.parse(body).model as string) ?? '' } catch { /* ignora */ }
        corpos.set(res, body)
        recebidos.push(body)
        if (modelo === 'modelo-pendurado') {
          esperando.push(res)
          return
        }
        responder(res, modelo === 'modelo-erro' ? { ok: true, enredo: 'sem cenas' } : RESPOSTA_VALIDA)
      })
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({
        server,
        url: `http://127.0.0.1:${port}`,
        soltar: (valido) => {
          for (const res of esperando.splice(0)) {
            if (!res.writableEnded) responder(res, valido ? RESPOSTA_VALIDA : { ok: true, enredo: 'sem cenas' })
          }
        },
        pendurados: () => esperando.filter((r) => !r.writableEnded).length,
        recebidos,
      })
    })
  })
}

let dir_app: string
let inst: InstanciaServidor | null = null
let base: string
let ollama: OllamaFake | null = null

beforeAll(async () => {
  ollama = await criar_ollama_fake()
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-enredo-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir_app, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: ollama.url,
    deps_voz: {},
  })
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(async () => {
  ollama?.soltar(true)
  await inst?.parar()
  ollama?.server.closeAllConnections()
  ollama?.server.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
})

async function criar_projeto(modelo: string): Promise<string> {
  // modelo-padrao · o modelo do sistema (e não o do projeto) é o que o Ollama fake recebe.
  definir_config(inst!.banco, 'ollama_modelo', modelo)
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: `Projeto ${Math.random().toString(36).slice(2, 8)}`, num_cenas: 2, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: { id: string } }).projeto.id
}

async function gerar(projeto_id: string): Promise<{ id: string; referencia: string }> {
  const res = await fetch(`${base}/api/projetos/${projeto_id}/gerar-enredo`, { method: 'POST' })
  expect(res.status).toBe(202)
  const corpo = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
  expect(corpo.jobs).toHaveLength(1)
  return corpo.jobs[0]
}

async function etapa_roteiro(projeto_id: string): Promise<{ estado: string; motivo?: string | null }> {
  const res = await fetch(`${base}/api/projetos/${projeto_id}/pipeline`)
  expect(res.status).toBe(200)
  const corpo = (await res.json()) as { etapas: Array<{ id: string; estado: string; motivo?: string | null }> }
  const etapa = corpo.etapas.find((e) => e.id === 'roteiro')
  expect(etapa).toBeTruthy()
  return etapa!
}

// episodios-e-documento · 4.4 · Espera a cadeia (plano + episódios) e devolve o job `final`;
// com `soltar`, responde válido a cada pedido pendurado até a cadeia acabar.
async function aguardar_cadeia(projeto_id: string, id: string, soltar = false): Promise<{ status: string }> {
  const t = soltar ? setInterval(() => ollama!.soltar(true), 5) : null
  try {
    return (await aguardar_cadeia_enredo(inst!.executor, inst!.banco, projeto_id, id))[0]
  } finally {
    if (t) clearInterval(t)
  }
}

// resumo-geral-aprovado: a cadeia só grava o plano; a etapa roteiro fica pronta depois da aprovação.
function aprovar_plano(projeto_id: string): void {
  inst!.banco.prepare('UPDATE projetos SET plano_aprovado_em = ? WHERE id = ?').run(Date.now(), projeto_id)
}

async function esperar_pendurado(): Promise<void> {
  for (let i = 0; i < 200 && (ollama?.pendurados() ?? 0) === 0; i++) {
    await new Promise((r) => setTimeout(r, 10))
  }
  expect(ollama?.pendurados()).toBeGreaterThan(0)
}

describe('projetos-e-cast 3.5b — POST gerar-enredo enfileira (202)', () => {
  it('responde 202 com a referência enredo:<id>:final e, ao drenar, as cenas estão gravadas', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    const job = await gerar(projeto_id)
    expect(job.referencia).toBe(`enredo:${projeto_id}:final`)
    const final = await aguardar_cadeia(projeto_id, job.id)
    expect(final.status).toBe('concluido')
    const res = await fetch(`${base}/api/projetos/${projeto_id}/cenas`)
    const { cenas } = (await res.json()) as { cenas: Array<{ ordem: number }> }
    expect(cenas.map((c) => c.ordem)).toEqual([1, 2])
  })

  it('resumo-geral-aprovado 1.2: o job de enredo só grava o plano (sem cenas e sem job gerar_cenas_episodio)', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    const job = await gerar(projeto_id)
    expect((await inst!.executor.aguardar(job.id)).status).toBe('concluido')
    const { cenas } = (await (await fetch(`${base}/api/projetos/${projeto_id}/cenas`)).json()) as { cenas: unknown[] }
    expect(cenas).toHaveLength(0)
    expect(listar_jobs(inst!.banco).filter((j) => j.projeto_id === projeto_id && j.nome === 'gerar_cenas_episodio')).toHaveLength(0)
  })

  it('projeto inexistente dá 404 em pt-BR', async () => {
    const res = await fetch(`${base}/api/projetos/nao-existe/gerar-enredo`, { method: 'POST' })
    expect(res.status).toBe(404)
    const corpo = (await res.json()) as { erro: string }
    expect(corpo.erro).toBe('Projeto não encontrado.')
  })
})

describe('projetos-e-cast 1.5 — instrucao do ajuste no gerar-enredo', () => {
  it('a instrução (com trim) segue até o prompt do plano', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    const antes = ollama!.recebidos.length
    const res = await fetch(`${base}/api/projetos/${projeto_id}/gerar-enredo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instrucao: '  Faça episódios mais curtos  ' }),
    })
    expect(res.status).toBe(202)
    const job = ((await res.json()) as { jobs: Array<{ id: string }> }).jobs[0]
    expect((await aguardar_cadeia(projeto_id, job.id)).status).toBe('concluido')
    const pedidos = ollama!.recebidos.slice(antes)
    expect(pedidos.length).toBeGreaterThan(0)
    expect(pedidos[0]).toContain('Ajuste pedido pelo usuário: Faça episódios mais curtos')
  })

  it('instrução com 1.001 caracteres dá 400 e não cria job', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    const jobs_do_projeto = (): number => listar_jobs(inst!.banco).filter((j) => j.projeto_id === projeto_id).length
    const antes = jobs_do_projeto()
    const res = await fetch(`${base}/api/projetos/${projeto_id}/gerar-enredo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instrucao: 'a'.repeat(1001) }),
    })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { erro: string }).erro).toBeTruthy()
    expect(jobs_do_projeto()).toBe(antes)
  })
})

describe('projetos-e-cast 3.5c — a etapa roteiro acompanha o job do enredo', () => {
  it('chat pendurado: roteiro em andamento', async () => {
    const projeto_id = await criar_projeto('modelo-pendurado')
    const job = await gerar(projeto_id)
    await esperar_pendurado()
    expect((await etapa_roteiro(projeto_id)).estado).toBe('andamento')
    expect((await aguardar_cadeia(projeto_id, job.id, true)).status).toBe('concluido')
  })

  it('chat inválido: roteiro em erro com motivo', async () => {
    const projeto_id = await criar_projeto('modelo-erro')
    const job = await gerar(projeto_id)
    expect((await inst!.executor.aguardar(job.id)).status).toBe('erro')
    const etapa = await etapa_roteiro(projeto_id)
    expect(etapa.estado).toBe('erro')
    expect(etapa.motivo).toBeTruthy()
  })

  it('chat válido e executor drenado: roteiro pronta', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    expect((await etapa_roteiro(projeto_id)).estado).toBe('pendente')
    await aguardar_cadeia(projeto_id, (await gerar(projeto_id)).id)
    aprovar_plano(projeto_id)
    expect((await etapa_roteiro(projeto_id)).estado).toBe('pronta')
  })

  it('re-geração pendurada sobre cenas existentes volta o roteiro para andamento', async () => {
    const projeto_id = await criar_projeto('modelo-pendurado')
    const primeiro = await gerar(projeto_id)
    await esperar_pendurado()
    expect((await aguardar_cadeia(projeto_id, primeiro.id, true)).status).toBe('concluido')
    aprovar_plano(projeto_id)
    expect((await etapa_roteiro(projeto_id)).estado).toBe('pronta')

    const segundo = await gerar(projeto_id)
    await esperar_pendurado()
    expect((await etapa_roteiro(projeto_id)).estado).toBe('andamento')
    expect((await aguardar_cadeia(projeto_id, segundo.id, true)).status).toBe('concluido')
  })
})

describe('projetos-e-cast 3.5c — reinício com o job do enredo executando', () => {
  it('o boot do executor marca o job órfão como interrompido e o roteiro volta à regra das cenas', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-enredo-boot-'))
    const banco = abrir_banco(path.join(dir, 'b.sqlite'))
    try {
      const projeto_id = projeto_de_teste(banco)
      const job = criar_job(banco, {
        nome: 'gerar_enredo',
        prioridade: 'interativo',
        projeto_id,
        referencia: `enredo:${projeto_id}:final`,
        parametros: { projeto_id },
      })
      marcar_executando(banco, job.id)
      const roteiro = (): string => calcular_pipeline(banco, projeto_id, dir).etapas.find((e) => e.id === 'roteiro')!.estado
      expect(roteiro()).toBe('andamento')
      // Reinício: o executor novo não tem o manipulador rodando; o boot interrompe o órfão.
      criar_executor({ banco, relogio: relogio_real, manipuladores: {}, gpus: [] }).iniciar()
      expect(obter_job(banco, job.id)?.status).toBe('interrompido')
      expect(roteiro()).toBe('pendente')
    } finally {
      banco.close()
      try { rmSync(dir, { recursive: true, force: true }) } catch { /* já removido */ }
    }
  })
})
