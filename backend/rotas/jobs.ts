// executor-jobs · D-8 · Rotas da fila (C-8, C-10): listar, criar (enfileira no executor),
// retomar e cancelar. Quem executa e muda o status é o executor; as transições manuais do F0
// (`/iniciar` e `/concluir`) saíram.
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import { limpar_concluidos, listar_historico, listar_jobs, obter_job, remover_job, STATUS_JOB, type StatusJob } from '../modulos/fila_jobs'
import type { ExecutorJobs } from '../modulos/executor_jobs'

export interface ContextoRotasJobs {
  banco: DatabaseSync
  executor: ExecutorJobs
}

export function registrar_rotas_jobs(app: Express, ctx: ContextoRotasJobs): void {
  const { banco, executor } = ctx

  app.get('/api/jobs', (_req, res) => {
    res.json({ jobs: listar_jobs(banco) })
  })

  // fila-e-historico-jobs · 1.3 · Histórico paginado (50 por página). `pagina` padrão 1 (inteiro ≥ 1);
  // `status` opcional, uma das situações de StatusJob. Declarada antes das rotas com `:id`.
  app.get('/api/jobs/historico', (req, res) => {
    const bruto = req.query.pagina
    const texto_pagina = bruto === undefined ? '1' : typeof bruto === 'string' ? bruto : ''
    const pagina = /^\d+$/.test(texto_pagina) ? Number(texto_pagina) : NaN
    if (!Number.isSafeInteger(pagina) || pagina < 1) {
      res.status(400).json({ erro: 'Informe uma página inteira, a partir de 1.' })
      return
    }
    const bruto_status = req.query.status
    let status: StatusJob | undefined
    if (bruto_status !== undefined) {
      if (typeof bruto_status !== 'string' || !(STATUS_JOB as readonly string[]).includes(bruto_status)) {
        res.status(400).json({ erro: `Situação desconhecida. Use uma de: ${STATUS_JOB.join(', ')}.` })
        return
      }
      status = bruto_status as StatusJob
    }
    res.json(listar_historico(banco, { pagina, status }))
  })

  // fila-e-historico-jobs · 1.2 · Limpa os concluídos (só `?status=concluido` é aceito).
  app.delete('/api/jobs', (req, res) => {
    if (req.query.status !== 'concluido') {
      res.status(400).json({ erro: 'Informe status=concluido para limpar a lista.' })
      return
    }
    res.json({ removidos: limpar_concluidos(banco).length })
  })

  // Descarta um job finalizado; pendente/executando → 409.
  app.delete('/api/jobs/:id', (req, res) => {
    const resultado = remover_job(banco, req.params.id)
    if (resultado === 'inexistente') {
      res.status(404).json({ erro: 'Job não encontrado.' })
      return
    }
    if (resultado === 'ativo') {
      res.status(409).json({ erro: 'Só é possível apagar jobs que não estejam pendentes ou em execução.' })
      return
    }
    res.json({ ok: true })
  })

  // Cria o job 'pendente' no executor (a GPU é escolhida pelo nome) e acorda o worker.
  app.post('/api/jobs', (req, res) => {
    const nome = typeof req.body?.nome === 'string' ? req.body.nome.trim() : ''
    if (!nome) {
      res.status(400).json({ erro: 'Informe o nome do job.' })
      return
    }
    const prioridade = req.body?.prioridade === 'interativo' ? 'interativo' : 'batch'
    res.status(201).json({ job: executor.enfileirar({ nome, prioridade, parametros: req.body?.parametros }) })
  })

  // Retomar passa pelo executor: volta a 'pendente' e acorda o worker (409 se não interrompido nem com erro).
  app.post('/api/jobs/:id/retomar', (req, res) => {
    if (!obter_job(banco, req.params.id)) {
      res.status(404).json({ erro: 'Job não encontrado.' })
      return
    }
    const job = executor.retomar(req.params.id)
    if (!job) {
      res.status(409).json({ erro: 'Só é possível retomar jobs interrompidos ou com erro.' })
      return
    }
    res.json({ job })
  })

  // Pendente sai da fila; executando recebe abort. Já finalizado → 409.
  app.post('/api/jobs/:id/cancelar', (req, res) => {
    if (!obter_job(banco, req.params.id)) {
      res.status(404).json({ erro: 'Job não encontrado.' })
      return
    }
    const job = executor.cancelar(req.params.id)
    if (!job) {
      res.status(409).json({ erro: 'Só é possível cancelar jobs pendentes ou em execução.' })
      return
    }
    res.json({ job })
  })
}
