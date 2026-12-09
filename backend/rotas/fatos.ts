// resumo-fiel-documento · 2.4 · Rotas dos fatos do documento (modo resumo): lista com estimativa,
// seleção/ordem, juntar vizinhos e extrair (enfileira o job `extrair_fatos`).
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import { z } from 'zod'
import type { ExecutorJobs } from '../modulos/executor_jobs'
import type { Job } from '../modulos/fila_jobs'
import { ErroOperacional } from '../modulos/erros'
import { obter_projeto, type Projeto } from '../modulos/projetos'
import { ler_documento_historia } from '../modulos/enredo'
import { estimar, juntar_fatos, listar_fatos, salvar_lista } from '../modulos/fatos_documento'

export interface ContextoRotasFatos {
  banco: DatabaseSync
  executor: ExecutorJobs
}

const esquema_lista = z.object({
  fatos: z.array(z.object({ id: z.string().min(1), selecionado: z.boolean() })),
})

const esquema_juntar = z.object({
  ids: z.tuple([z.string().min(1), z.string().min(1)]),
})

export function referencia_fatos(projeto_id: string): string {
  return `fatos:${projeto_id}`
}

export function enfileirar_extrair_fatos(executor: ExecutorJobs, projeto_id: string): Job {
  return executor.enfileirar({
    nome: 'extrair_fatos',
    prioridade: 'interativo',
    projeto_id,
    referencia: referencia_fatos(projeto_id),
    parametros: { projeto_id },
  })
}

function exigir_projeto(banco: DatabaseSync, id: string): Projeto {
  const projeto = obter_projeto(banco, id)
  if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.', 404)
  return projeto
}

function invalido(): ErroOperacional {
  return new ErroOperacional('Dados inválidos.', 'Confira o formato do corpo da requisição.', 400)
}

function resposta(banco: DatabaseSync, projeto_id: string) {
  const projeto = exigir_projeto(banco, projeto_id)
  return { nivel: projeto.nivel_resumo, fatos: listar_fatos(banco, projeto_id), estimativa: estimar(banco, projeto_id) }
}

export function registrar_rotas_fatos(app: Express, { banco, executor }: ContextoRotasFatos): void {
  app.get('/api/projetos/:id/fatos', (req, res) => {
    res.json(resposta(banco, req.params.id))
  })

  app.put('/api/projetos/:id/fatos', (req, res) => {
    exigir_projeto(banco, req.params.id)
    const lido = esquema_lista.safeParse(req.body ?? {})
    if (!lido.success) throw invalido()
    salvar_lista(banco, req.params.id, lido.data.fatos)
    res.json(resposta(banco, req.params.id))
  })

  app.post('/api/projetos/:id/fatos/juntar', (req, res) => {
    exigir_projeto(banco, req.params.id)
    const lido = esquema_juntar.safeParse(req.body ?? {})
    if (!lido.success) throw invalido()
    juntar_fatos(banco, req.params.id, lido.data.ids[0], lido.data.ids[1])
    res.json(resposta(banco, req.params.id))
  })

  app.post('/api/projetos/:id/fatos/extrair', (req, res) => {
    const projeto = exigir_projeto(banco, req.params.id)
    if (ler_documento_historia(banco, projeto.id) === null) {
      throw new ErroOperacional(
        'O projeto não tem documento para extrair os fatos.',
        'Envie o documento da história na etapa Ideia e tente de novo.',
        409,
      )
    }
    if (projeto.modo_documento !== 'resumo') {
      throw new ErroOperacional(
        'Os fatos só existem no modo resumo do documento.',
        'Escolha o modo "resumo" nas configurações do projeto e tente de novo.',
        409,
      )
    }
    const job = enfileirar_extrair_fatos(executor, projeto.id)
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })
}
