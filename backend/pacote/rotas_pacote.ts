// pacote-publicacao · 1.4 (D3, D4) · Rotas de leitura e edição do pacote do episódio (spec pacote-episodio:
// "Pacote do episódio" e "Limites dos campos do pacote"). Geração, aprovação e capa vêm nas tarefas seguintes.
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import * as z from 'zod'
import { pedido_atualizar_pacote_schema, type RespostaPacote } from '../../compartilhado/contratos/pacote'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { criar_pacotes, type Pacotes } from './pacotes'
import { exemplos_das_referencias } from './exemplos_referencias'
import { assinatura_do_pacote } from '../roteiro/pacote_do_roteiro'
import { NOME_JOB_GERAR_DESCRICAO } from './job_gerar_descricao'
import { estado_da_capa, pasta_da_capa } from './estado_capa'
import { NOME_JOB_GERAR_PACOTE } from './job_gerar_pacote'
import { enfileirar_episodio, referencia_episodio } from '../roteiro/job_enredo'

export interface ContextoRotasPacote {
  banco: DatabaseSync
  executor: Pick<ExecutorJobs, 'enfileirar'>
  resolver_workspace: () => string
}

const pedido_gerar_schema = z.strictObject({ instrucao: z.string().trim().max(500).optional() })

const corpo_invalido = () =>
  new ErroOperacional('Dados do pacote inválidos.', 'Confira os limites: título até 100 caracteres, texto da capa até 28, descrição até 5.000 e tags até 500 no total.', 400)

export function registrar_rotas_pacote(app: Express, ctx: ContextoRotasPacote): void {
  const repo = (): Pacotes => criar_pacotes({ banco: ctx.banco })

  const exigir_episodio = (projeto_id: string, numero: number): void => {
    const achou = ctx.banco.prepare('SELECT 1 FROM episodios WHERE projeto_id = ? AND numero = ?').get(projeto_id, numero)
    if (!achou) throw new ErroOperacional('Episódio não encontrado.', 'Atualize a lista de episódios.', 404)
  }

  const numero_de = (texto: string): number => {
    const n = Number(texto)
    return Number.isInteger(n) && n >= 1 ? n : 0
  }

  const resposta = (projeto_id: string, numero: number): RespostaPacote => {
    const { estado, pacote } = repo().ler(projeto_id, numero)
    return {
      estado,
      pacote,
      capa: estado_da_capa(ctx.banco, ctx.resolver_workspace(), projeto_id, numero, pacote),
      roteiro_desatualizado: pacote !== null && pacote.titulo !== null && pacote.assinatura_roteiro !== null && pacote.assinatura_roteiro !== assinatura_do_pacote(pacote.titulo, pacote.promessa),
      exemplos: exemplos_das_referencias(ctx.banco, projeto_id),
      pasta: pasta_da_capa(ctx.banco, ctx.resolver_workspace(), projeto_id, numero),
    }
  }

  app.get('/api/projetos/:id/episodios/:n/pacote', (req, res) => {
    const numero = numero_de(req.params.n)
    exigir_episodio(req.params.id, numero)
    res.json(resposta(req.params.id, numero))
  })

  app.put('/api/projetos/:id/episodios/:n/pacote', (req, res) => {
    const numero = numero_de(req.params.n)
    exigir_episodio(req.params.id, numero)
    const lido = pedido_atualizar_pacote_schema.safeParse(req.body ?? {})
    if (!lido.success) throw corpo_invalido()
    repo().editar(req.params.id, numero, lido.data)
    res.json(resposta(req.params.id, numero))
  })

  // 2.3 (D3) · Pedido de geração: exige plano aprovado e nenhum job de pacote ativo para o mesmo episódio.
  app.post('/api/projetos/:id/episodios/:n/pacote/gerar', (req, res) => {
    const projeto_id = req.params.id
    const numero = numero_de(req.params.n)
    exigir_episodio(projeto_id, numero)
    const lido = pedido_gerar_schema.safeParse(req.body ?? {})
    if (!lido.success) throw new ErroOperacional('Instrução inválida.', 'Escreva a instrução com até 500 caracteres.', 400)
    const aprovado = ctx.banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get(projeto_id) as { plano_aprovado_em: number | null } | undefined
    if (aprovado?.plano_aprovado_em === null || aprovado?.plano_aprovado_em === undefined) {
      throw new ErroOperacional('Aprove o plano de episódios antes de gerar o pacote.', 'Revise e aprove o plano na etapa Roteiro.', 409)
    }
    const referencia = `pacote:${projeto_id}:ep_${numero}`
    const ativo = ctx.banco.prepare("SELECT 1 AS x FROM jobs WHERE nome = ? AND referencia = ? AND status IN ('pendente', 'executando') LIMIT 1").get(NOME_JOB_GERAR_PACOTE, referencia)
    if (ativo) throw new ErroOperacional('O pacote deste episódio já está sendo gerado.', 'Aguarde o fim do trabalho em andamento.', 409)
    const instrucao = lido.data.instrucao
    const job = ctx.executor.enfileirar({
      nome: NOME_JOB_GERAR_PACOTE, prioridade: 'interativo', projeto_id, referencia,
      parametros: { projeto_id, numero, ...(instrucao ? { instrucao } : {}) },
    })
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })

  // 3.1 (D4) · Aprova o pacote e, se o episódio ainda não tem cenas e a ordem permite, enfileira só o bloco 1.
  app.post('/api/projetos/:id/episodios/:n/pacote/aprovar', (req, res) => {
    const projeto_id = req.params.id
    const numero = numero_de(req.params.n)
    exigir_episodio(projeto_id, numero)
    const { ja_aprovado } = repo().aprovar(projeto_id, numero)
    const jobs: Array<{ id: string; referencia: string | null }> = []
    if (!ja_aprovado && deve_escrever_bloco_1(projeto_id, numero)) {
      const job = enfileirar_episodio(ctx.executor, projeto_id, numero)
      jobs.push({ id: job.id, referencia: job.referencia })
    }
    res.json({ ...resposta(projeto_id, numero), jobs })
  })

  const deve_escrever_bloco_1 = (projeto_id: string, numero: number): boolean => {
    const plano = ctx.banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get(projeto_id) as { plano_aprovado_em: number | null } | undefined
    if (plano?.plano_aprovado_em == null) return false
    if ((ctx.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ? AND episodio = ?').get(projeto_id, numero) as { n: number }).n > 0) return false
    if (numero > 1) {
      const anterior = ctx.banco.prepare('SELECT concluido_em FROM episodios WHERE projeto_id = ? AND numero = ?').get(projeto_id, numero - 1) as { concluido_em: number | null } | undefined
      if (!anterior || anterior.concluido_em === null) return false
    }
    return !ctx.banco.prepare("SELECT 1 FROM jobs WHERE referencia = ? AND status IN ('pendente', 'executando') LIMIT 1").get(referencia_episodio(projeto_id, numero))
  }

  // 5.1 (D8) · Descrição e tags: exige pacote aprovado e cenas no episódio.
  app.post('/api/projetos/:id/episodios/:n/pacote/descricao', (req, res) => {
    const projeto_id = req.params.id
    const numero = numero_de(req.params.n)
    exigir_episodio(projeto_id, numero)
    if (repo().ler(projeto_id, numero).estado !== 'aprovado') {
      throw new ErroOperacional('O pacote do episódio ainda não foi aprovado.', 'Aprove o pacote antes de pedir a descrição.', 409)
    }
    const { n } = ctx.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ? AND episodio = ?').get(projeto_id, numero) as { n: number }
    if (n === 0) throw new ErroOperacional('O episódio ainda não tem cenas.', 'Escreva o roteiro do episódio antes de gerar a descrição.', 409)
    const referencia = `descricao:${projeto_id}:ep_${numero}`
    if (ctx.banco.prepare("SELECT 1 FROM jobs WHERE referencia = ? AND status IN ('pendente', 'executando') LIMIT 1").get(referencia)) {
      throw new ErroOperacional('A descrição deste episódio já está sendo gerada.', 'Aguarde o fim do trabalho em andamento.', 409)
    }
    const job = ctx.executor.enfileirar({ nome: NOME_JOB_GERAR_DESCRICAO, prioridade: 'interativo', projeto_id, referencia, parametros: { projeto_id, numero } })
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })
}
