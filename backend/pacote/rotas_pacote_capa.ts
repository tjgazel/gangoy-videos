// pacote-publicacao · 4.4 (D7) · `POST /api/projetos/:id/episodios/:n/pacote/capa`: pede a capa do episódio.
// `modo` `imagem` gera o fundo no ComfyUI e compõe (`render_capa`); `texto` só recompõe sobre o fundo (`compor_capa`).
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import * as z from 'zod'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { pasta_episodio } from '../nucleo/caminhos'
import { estilo_do_visual } from '../midia/prompt_cena'
import { ARQUIVO_FUNDO, projeto_da_capa } from './estado_capa'

export interface ContextoRotasPacoteCapa {
  banco: DatabaseSync
  executor: Pick<ExecutorJobs, 'enfileirar'>
  resolver_workspace: () => string
}

const pedido_capa_schema = z.strictObject({ modo: z.enum(['imagem', 'texto']), nova_versao: z.boolean().optional() })

export const referencia_capa = (projeto_id: string, numero: number): string => `capa:${projeto_id}:ep_${numero}`

export function registrar_rotas_pacote_capa(app: Express, ctx: ContextoRotasPacoteCapa): void {
  app.post('/api/projetos/:id/episodios/:n/pacote/capa', (req, res) => {
    const projeto_id = req.params.id
    const numero = Number(req.params.n)
    const projeto = projeto_da_capa(ctx.banco, projeto_id)
    if (!projeto || !Number.isInteger(numero) || !ctx.banco.prepare('SELECT 1 FROM episodios WHERE projeto_id = ? AND numero = ?').get(projeto_id, numero)) {
      throw new ErroOperacional('Episódio não encontrado.', 'Atualize a lista de episódios.', 404)
    }
    const lido = pedido_capa_schema.safeParse(req.body ?? {})
    if (!lido.success) throw new ErroOperacional('Pedido de capa inválido.', 'Use modo "imagem" ou "texto".', 400)
    const { modo, nova_versao } = lido.data
    const linha = ctx.banco.prepare('SELECT capa_prompt, capa_texto, capa_variacao FROM pacotes WHERE projeto_id = ? AND numero = ?')
      .get(projeto_id, numero) as { capa_prompt: string; capa_texto: string; capa_variacao: number } | undefined
    if (!linha || !linha.capa_prompt.trim() || !linha.capa_texto.trim()) {
      throw new ErroOperacional('A capa ainda não tem prompt ou texto.', 'Preencha o prompt da imagem e o texto da capa no pacote.', 409)
    }
    const workspace = ctx.resolver_workspace()
    if (modo === 'texto' && !existsSync(path.join(pasta_episodio(workspace, projeto.alias, numero), ARQUIVO_FUNDO))) {
      throw new ErroOperacional('A capa ainda não tem uma imagem de fundo.', 'Gere a capa com imagem primeiro.', 409)
    }
    const referencia = referencia_capa(projeto_id, numero)
    if (ctx.banco.prepare("SELECT 1 FROM jobs WHERE referencia = ? AND status IN ('pendente', 'executando') LIMIT 1").get(referencia)) {
      throw new ErroOperacional('A capa deste episódio já está sendo gerada.', 'Aguarde o fim do trabalho em andamento.', 409)
    }
    const variacao = Number(linha.capa_variacao) + (modo === 'imagem' && nova_versao ? 1 : 0)
    if (variacao !== Number(linha.capa_variacao)) {
      ctx.banco.prepare('UPDATE pacotes SET capa_variacao = ? WHERE projeto_id = ? AND numero = ?').run(variacao, projeto_id, numero)
    }
    const job = ctx.executor.enfileirar({
      nome: modo === 'imagem' ? 'render_capa' : 'compor_capa',
      prioridade: 'interativo',
      projeto_id,
      referencia,
      parametros: {
        alias: projeto.alias, numero, workspace, capa_prompt: linha.capa_prompt, capa_texto: linha.capa_texto, variacao,
        estilo_visual: estilo_do_visual(projeto.visual), marca: projeto.marca,
      },
    })
    res.status(202).json({ jobs: [{ id: job.id, referencia: job.referencia }] })
  })
}
