// formatos · 1.4 (D1) · Rotas da biblioteca de formatos (spec formatos-serie: "Biblioteca global de formatos").
// Prontos: `PUT` e `DELETE` respondem 409 (no repositório). A geração a partir de referências é a tarefa 4.2.
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import {
  pedido_atualizar_formato_schema,
  pedido_criar_formato_schema,
  type RespostaFormato,
  type RespostaListaFormatos,
} from '../../compartilhado/contratos/formato'
import { ErroOperacional } from '../nucleo/erros'
import { criar_formatos, type Formatos } from './formatos'
import { NOME_JOB_GERAR_FORMATO, tem_ficha } from './job_gerar_formato'
import { criar_referencias } from '../referencias/referencias'
import type { ExecutorJobs } from '../fila/executor_jobs'

export interface ContextoRotasFormatos {
  banco: DatabaseSync
  executor: Pick<ExecutorJobs, 'enfileirar'>
}

const corpo_invalido = () =>
  new ErroOperacional('Dados do formato inválidos.', 'Confira o nome e os limites de cada campo do formato.', 400)
const ids_invalidos = () =>
  new ErroOperacional('Escolha de 1 a 3 referências que já tenham ficha.', 'Estude as referências na tela Referências antes de gerar o formato.', 400)

export function registrar_rotas_formatos(app: Express, ctx: ContextoRotasFormatos): void {
  const repo = (): Formatos => criar_formatos({ banco: ctx.banco })
  const resposta = (formato: RespostaFormato['formato']): RespostaFormato => ({ formato })
  const nao_encontrado = () => new ErroOperacional('Formato não encontrado.', 'Atualize a lista de formatos.', 404)

  app.get('/api/formatos', (_req, res) => {
    const corpo: RespostaListaFormatos = { formatos: repo().listar() }
    res.json(corpo)
  })

  // formatos · 4.2 · Gera um formato de 1 a 3 referências com ficha (de canal ou de vídeo; à mão ou vindas do Radar).
  app.post('/api/formatos/gerar', (req, res) => {
    const ids = (req.body as { referencias_ids?: unknown } | null)?.referencias_ids
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 || !ids.every((i) => typeof i === 'string') || new Set(ids).size !== ids.length) {
      throw ids_invalidos()
    }
    const referencias = criar_referencias({ banco: ctx.banco })
    const todas_com_ficha = (ids as string[]).every((id) => {
      const r = referencias.obter(id)
      return r !== null && tem_ficha(r)
    })
    if (!todas_com_ficha) throw ids_invalidos()
    const job = ctx.executor.enfileirar({
      nome: NOME_JOB_GERAR_FORMATO, prioridade: 'batch', projeto_id: null,
      referencia: `formato:${ids.join('+')}`, parametros: { referencias_ids: ids },
    })
    res.status(202).json({ job: { id: job.id, referencia: job.referencia } })
  })

  app.get('/api/formatos/:id', (req, res) => {
    const f = repo().obter(req.params.id)
    if (!f) throw nao_encontrado()
    res.json(resposta(f))
  })

  app.post('/api/formatos', (req, res) => {
    const lido = pedido_criar_formato_schema.safeParse(req.body ?? {})
    if (!lido.success) throw corpo_invalido()
    res.status(201).json(resposta(repo().criar(lido.data)))
  })

  app.put('/api/formatos/:id', (req, res) => {
    const lido = pedido_atualizar_formato_schema.safeParse(req.body ?? {})
    if (!lido.success) throw corpo_invalido()
    res.json(resposta(repo().atualizar(req.params.id, lido.data)))
  })

  app.delete('/api/formatos/:id', (req, res) => {
    repo().apagar(req.params.id)
    res.status(204).end()
  })

  app.post('/api/formatos/:id/duplicar', (req, res) => {
    res.status(201).json(resposta(repo().duplicar(req.params.id)))
  })
}
