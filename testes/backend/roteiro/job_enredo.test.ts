// F1 · T-5 · Job de gerar enredo na fila + SSE (C-5):
//  - gerar_enredo_cria_job_interativo: POST gerar-enredo (happy) → GET /api/jobs tem
//    job "gerar_enredo" com prioridade 'interativo' e status 'concluido'
//  - job_enredo_emite_sse: assinante de eventos recebe job_atualizado
//    em cada transição (pendente → executando → concluido)
//  - job_enredo_erro_falha_na_fila: POST com modelo-erro → 202 + job
//    status 'erro' com mensagem e sugestao preenchidos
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
import { criar_executor, type ExecutorJobs } from '../../../backend/fila/executor_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_manipulador_gerar_cenas_episodio, criar_manipulador_gerar_enredo, enfileirar_enredo } from '../../../backend/roteiro/job_enredo'
import { listar_cenas, type FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import { obter_projeto } from '../../../backend/projetos/projetos'
import { listar_jobs, type Job } from '../../../backend/fila/fila_jobs'
import {
  aguardar_cadeia_enredo,
  banco_temporario,
  chat_fake_fases,
  episodios_fake,
  projeto_de_teste,
  resposta_fake_em_fases,
  type BancoTemporario,
} from '../../apoio/auxiliar_enredo'
import { canal_padrao } from '../../apoio/canal_padrao'

function criar_ollama_fake(): Promise<{ server: Server; url: string }> {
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
        const resposta = modelo === 'modelo-erro'
          ? { ok: true, enredo: 'Texto sem o campo cenas' }
          : {
              ok: true,
              enredo: 'Enredo T-5: teste de job na fila com SSE.',
              cenas: [
                { ordem: 1, descricao: 'Cena 1: Ana encontra o mapa', texto_fala: 'Encontrei o mapa!', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
                { ordem: 2, descricao: 'Cena 2: cruzar a floresta', texto_fala: 'Vamos cruzar a floresta.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
              ],
            }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        // episodios-e-documento · 4.4 · enredo em cadeia: plano (1 episódio) e depois as cenas.
        res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(resposta_fake_em_fases(body, resposta)) } }))
      })
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}` })
    })
  })
}

let dir_app: string
let inst: InstanciaServidor | null
let base: string
let ollama_fake: { server: Server; url: string } | null

beforeAll(async () => {
  ollama_fake = await criar_ollama_fake()
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f1-job-'))
  inst = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0, fonte_sistema, ollama_fake.url)
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(() => {
  void inst?.parar()
  ollama_fake?.server.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
})

async function criar_projeto(modelo = 'modelo-ok'): Promise<string> {
  // modelo-padrao · o modelo do sistema (e não o do projeto) é o que o Ollama fake recebe.
  definir_config(inst!.banco, 'ollama_modelo', modelo)
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto T-5', num_cenas: 2, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  const { projeto } = (await res.json()) as { projeto: { id: string } }
  return projeto.id
}

// F3 · T-3.2 · "falante" deve ser "narrador" ou personagem do projeto
// (spec enredo-cenas): o happy path usa a mistura 'Ana' + 'narrador',
// então 'Ana' precisa existir no projeto.
async function criar_personagem(projeto_id: string, nome: string): Promise<void> {
  const res = await fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome, descricao_visual: 'personagem de teste' }),
  })
  expect(res.status, `criar_personagem "${nome}" deve devolver 201`).toBe(201)
}

function capturar(): { eventos: Array<{ tipo: string; dados: unknown }>; des: () => void } {
  const eventos: Array<{ tipo: string; dados: unknown }> = []
  const des = inst!.barramento.assinar((tipo, dados) => eventos.push({ tipo, dados }))
  return { eventos, des }
}

// projetos-e-cast · D-7 · A rota enfileira e responde 202; o teste espera o job no executor.
async function gerar_e_aguardar(projeto_id: string): Promise<Job> {
  const res = await fetch(`${base}/api/projetos/${projeto_id}/gerar-enredo`, { method: 'POST' })
  expect(res.status, 'gerar-enredo deve devolver 202').toBe(202)
  const { jobs } = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
  expect(jobs[0].referencia).toBe(`enredo:${projeto_id}:final`)
  // episodios-e-documento · 4.4 · espera a cadeia (plano + episódios) e devolve o job `final`.
  return (await aguardar_cadeia_enredo(inst!.executor, inst!.banco, projeto_id, jobs[0].id))[0]
}

describe('F1 T-5 — C-5: job interativo + SSE', () => {
  it('barramento por instância: um segundo servidor no ar não recebe o job_atualizado do primeiro', async () => {
    const dir_b = mkdtempSync(path.join(tmpdir(), 'gangoy-f1-job-b-'))
    const outro = criar_servidor({ caminho_banco: path.join(dir_b, 'gangoy.sqlite'), porta: 0 })
    await outro.iniciar()
    const do_outro: string[] = []
    const des_outro = outro.barramento.assinar((tipo) => do_outro.push(tipo))
    const { eventos, des } = capturar()
    try {
      const projeto_id = await criar_projeto('modelo-ok')
      await criar_personagem(projeto_id, 'Ana')
      expect((await gerar_e_aguardar(projeto_id)).status).toBe('concluido')
      expect(eventos.some((e) => e.tipo === 'job_atualizado')).toBe(true)
      expect(do_outro).toEqual([])
    } finally {
      des()
      des_outro()
      await outro.parar()
      try { rmSync(dir_b, { recursive: true, force: true }) } catch { /* já removido */ }
    }
  })

  it('gerar-enredo cria job interativo com projeto_id, emite pendente → executando → concluido e grava o enredo', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    await criar_personagem(projeto_id, 'Ana')
    const { eventos, des } = capturar()
    try {
      expect((await gerar_e_aguardar(projeto_id)).status).toBe('concluido')
    } finally {
      des()
    }
    expect(obter_projeto(inst!.banco, projeto_id)?.enredo).toBe('Enredo T-5: teste de job na fila com SSE.')
    expect(listar_cenas(inst!.banco, projeto_id).map((c) => c.ordem)).toEqual([1, 2])

    const jobs = eventos
      .filter((e) => e.tipo === 'job_atualizado')
      .map((e) => (e.dados as { job: { nome: string; status: string; prioridade: string; projeto_id: string | null } }).job)
      .filter((j) => j.nome === 'gerar_enredo')
    const status = jobs.map((j) => j.status).filter((s, i, arr) => i === 0 || arr[i - 1] !== s)
    expect(status).toEqual(['pendente', 'executando', 'concluido'])
    for (const j of jobs) {
      expect(j.prioridade).toBe('interativo')
      expect(j.projeto_id).toBe(projeto_id)
    }
  })

  it('gerar_enredo_cria_job_interativo: happy → GET /api/jobs tem "gerar_enredo" + interativo + concluido', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    await criar_personagem(projeto_id, 'Ana')

    expect((await gerar_e_aguardar(projeto_id)).status).toBe('concluido')

    const res_jobs = await fetch(`${base}/api/jobs`)
    expect(res_jobs.status).toBe(200)
    const { jobs } = (await res_jobs.json()) as {
      jobs: Array<{ nome: string; prioridade: string; status: string }>
    }
    const job = jobs.find((j) => j.nome === 'gerar_enredo')
    expect(job, 'deve haver job "gerar_enredo" na fila').toBeTruthy()
    expect(job!.prioridade).toBe('interativo')
    expect(job!.status).toBe('concluido')
  })

  it('job_enredo_emite_sse: assinante recebe job_atualizado (pendente, executando, concluido)', async () => {
    const projeto_id = await criar_projeto('modelo-ok')
    await criar_personagem(projeto_id, 'Ana')
    const { eventos, des } = capturar()

    try {
      expect((await gerar_e_aguardar(projeto_id)).status).toBe('concluido')
    } finally {
      des()
    }

    const job_events = eventos
      .filter((e) => e.tipo === 'job_atualizado')
      .map((e) => (e.dados as { job: { status: string; prioridade: string } }).job)

    const statuses = job_events.map((j) => j.status)
    expect(statuses, 'transições pendente→executando→concluido').toContain('pendente')
    expect(statuses).toContain('executando')
    expect(statuses).toContain('concluido')

    for (const j of job_events) {
      expect(j.prioridade, 'todos os eventos devem ter prioridade interativa').toBe('interativo')
    }
  })

  it('job_enredo_erro_falha_na_fila: modelo-erro → 202 + job "erro" com mensagem e sugestao', async () => {
    const projeto_id = await criar_projeto('modelo-erro')

    const final = await gerar_e_aguardar(projeto_id)
    expect(final.status, 'validação inválida → job em erro').toBe('erro')
    expect(final.mensagem).toBeTruthy()
    expect(final.sugestao).toBeTruthy()

    const res_jobs = await fetch(`${base}/api/jobs`)
    const { jobs } = (await res_jobs.json()) as {
      jobs: Array<{ nome: string; status: string; mensagem: string | null; sugestao: string | null }>
    }
    const job_erro = jobs.filter((j) => j.nome === 'gerar_enredo' && j.status === 'erro').at(-1)
    expect(job_erro, 'deve haver job com status "erro"').toBeTruthy()
    expect(job_erro!.mensagem).toBeTruthy()
    expect(job_erro!.sugestao).toBeTruthy()
  })
})

// projetos-e-cast · 3.5a · D-7 · `enfileirar_enredo` cria o job `gerar_enredo` interativo com a
// referência `enredo:<id>:final`; o executor o roda depois (sem chamar o chat na hora).
describe('projetos-e-cast 3.5a — enfileirar_enredo', () => {

  function montar(chat: FuncaoChatOllama): { tmp: BancoTemporario; executor: ExecutorJobs; projeto_id: string } {
    const tmp = banco_temporario()
    const projeto_id = projeto_de_teste(tmp.banco)
    // episodios-e-documento · 4.4 · os dois manipuladores da cadeia, ligados ao próprio executor.
    let executor: ExecutorJobs | null = null
    const deps = { banco: tmp.banco, chat, obter_executor: () => executor! }
    executor = criar_executor({
      banco: tmp.banco,
      relogio: relogio_real,
      manipuladores: {
        gerar_enredo: criar_manipulador_gerar_enredo(deps),
        gerar_cenas_episodio: criar_manipulador_gerar_cenas_episodio(deps),
      },
      gpus: [],
    })
    return { tmp, executor, projeto_id }
  }

  // O worker pode tocar o chat no mesmo tick do `enfileirar`; o que importa é não esperar a resposta:
  // o job volta 'pendente' e nada foi gravado ainda.
  it('enfileirar: devolve o job pendente com a referência, sem esperar o chat; ao drenar, conclui e grava as cenas', async () => {
    const { tmp, executor, projeto_id } = montar(chat_fake_fases({ episodios: episodios_fake(1), cenas_por_episodio: () => [{}] }).chat)
    try {
      const job = enfileirar_enredo(executor, projeto_id)
      expect(job.status).toBe('pendente')
      expect(job.referencia).toBe(`enredo:${projeto_id}:final`)
      expect(job.nome).toBe('gerar_enredo')
      expect(job.prioridade).toBe('interativo')
      expect(job.projeto_id).toBe(projeto_id)
      expect(job.gpu).toBeNull()
      expect(listar_cenas(tmp.banco, projeto_id)).toHaveLength(0)
      const [final] = await aguardar_cadeia_enredo(executor, tmp.banco, projeto_id, job.id)
      expect(final.status).toBe('concluido')
      expect(listar_cenas(tmp.banco, projeto_id)).toHaveLength(2)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('resumo-geral-aprovado 1.2: o job de enredo concluído só grava o plano (nenhuma cena, nenhum job gerar_cenas_episodio)', async () => {
    const { tmp, executor, projeto_id } = montar(chat_fake_fases({ episodios: episodios_fake(2), cenas_por_episodio: () => [{}] }).chat)
    try {
      const final = await executor.aguardar(enfileirar_enredo(executor, projeto_id).id)
      expect(final.status).toBe('concluido')
      expect(listar_cenas(tmp.banco, projeto_id)).toHaveLength(0)
      expect(listar_jobs(tmp.banco).filter((j) => j.nome === 'gerar_cenas_episodio')).toHaveLength(0)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('chat com JSON inválido: o job termina em erro com a mensagem preenchida', async () => {
    const { tmp, executor, projeto_id } = montar(async () => ({ message: { role: 'assistant', content: 'isto não é json' } }))
    try {
      const final = await executor.aguardar(enfileirar_enredo(executor, projeto_id).id)
      expect(final.status).toBe('erro')
      expect(final.mensagem).toBeTruthy()
      expect(listar_cenas(tmp.banco, projeto_id)).toHaveLength(0)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('cancelar aborta a chamada ao Ollama (signal) e o job fica interrompido sem gravar cenas', async () => {
    let recebido: AbortSignal | undefined
    const { tmp, executor, projeto_id } = montar((_pedido, signal) => {
      recebido = signal
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('abortado')))
      })
    })
    try {
      const job = enfileirar_enredo(executor, projeto_id)
      while (!recebido) await new Promise((r) => setImmediate(r))
      executor.cancelar(job.id)
      const final = await executor.aguardar(job.id)
      expect(recebido.aborted).toBe(true)
      expect(final.status).toBe('interrompido')
      expect(listar_cenas(tmp.banco, projeto_id)).toHaveLength(0)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })
})
