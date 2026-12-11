// referencias-visuais · 3.4 · Rotas da referência visual da ficha: pedir candidatas (uma ficha ou as que faltam na
// série), aprovar e remover. As recusas são ErroOperacional (404, 409, 422) com mensagem e sugestão em pt-BR.
import { rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import * as z from 'zod'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { Job } from '../fila/fila_jobs'
import { garantir_kit_imagem, type DepsModelos } from '../modelos/catalogo_modelos'
import { pasta_ficha } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import { validar } from '../nucleo/validar'
import { obter_projeto, type Projeto } from '../projetos/projetos'
import { listar_personagens, obter_personagem, type Personagem } from './personagens'
import { assinatura_candidata, prompt_referencia, seed_candidata } from './prompt_referencia'
import { aprovar_referencia, estilo_da_serie, nome_candidata, remover_referencia } from './referencia_ficha'

export interface ContextoRotasReferenciasVisuais {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  deps_modelos?: DepsModelos
}

const esquema_aprovar = z.object({ indice: z.number().int().min(1).max(4) }).strict()

const MOTIVO_SEM_INGLES = 'A ficha não tem a descrição visual em inglês.'

function ficha_ou_404(banco: DatabaseSync, id: string): { ficha: Personagem; projeto: Projeto } {
  const linha = banco.prepare('SELECT projeto_id FROM personagens WHERE id = ?').get(id) as { projeto_id: string } | undefined
  const projeto = linha ? obter_projeto(banco, linha.projeto_id) : null
  const ficha = linha && projeto ? obter_personagem(banco, linha.projeto_id, id) : null
  if (!ficha || !projeto) throw new ErroOperacional('Personagem não encontrado.', 'Atualize a lista de personagens.', 404)
  return { ficha, projeto }
}

const tem_ingles = (f: Personagem): boolean => (f.descricao_visual_en ?? '').trim() !== ''

function rodada_ativa(banco: DatabaseSync, ficha_id: string): boolean {
  return Boolean(banco.prepare("SELECT 1 FROM jobs WHERE referencia LIKE ? AND status IN ('pendente', 'executando') LIMIT 1").get(`ref_visual:${ficha_id}:%`))
}

function recusar_rodada_ativa(banco: DatabaseSync, ficha: Personagem): void {
  if (rodada_ativa(banco, ficha.id)) {
    throw new ErroOperacional(
      `Já há candidatas sendo geradas para ${ficha.nome}.`,
      'Espere o fim dos jobs na fila ou cancele-os.',
      409,
    )
  }
}

// D5 · Apaga as candidatas anteriores (linhas e arquivos), soma 1 na rodada e enfileira os 4 jobs. A referência
// aprovada não é tocada. As recusas já foram feitas pelo chamador.
function pedir_rodada(ctx: ContextoRotasReferenciasVisuais, ficha: Personagem, projeto: Projeto): Job[] {
  const { banco, executor } = ctx
  const workspace = ctx.resolver_workspace()
  const prompt = prompt_referencia(ficha, estilo_da_serie(projeto.visual))
  const assinatura = assinatura_candidata(prompt)
  const pasta = pasta_ficha(workspace, projeto.alias, ficha.id)
  const { rodada } = banco.prepare('SELECT referencia_rodada AS rodada FROM personagens WHERE id = ?').get(ficha.id) as { rodada: number }
  const nova = rodada + 1
  banco.prepare('DELETE FROM candidatas_referencia WHERE personagem_id = ?').run(ficha.id)
  for (const i of [1, 2, 3, 4]) rmSync(path.join(pasta, nome_candidata(i)), { force: true })
  banco.prepare('UPDATE personagens SET referencia_rodada = ? WHERE id = ?').run(nova, ficha.id)
  return [1, 2, 3, 4].map((indice) =>
    executor.enfileirar({
      nome: 'render_referencia',
      prioridade: 'interativo',
      projeto_id: projeto.id,
      referencia: `ref_visual:${ficha.id}:${indice}`,
      parametros: {
        ficha_id: ficha.id,
        alias: projeto.alias,
        workspace,
        indice,
        prompt: prompt.positivo,
        negativo: prompt.negativo,
        seed: seed_candidata(ficha.seed, nova, indice),
        largura: prompt.largura,
        altura: prompt.altura,
        assinatura,
      },
    }),
  )
}

export function registrar_rotas_referencias_visuais(app: Express, ctx: ContextoRotasReferenciasVisuais): void {
  const { banco, resolver_workspace, deps_modelos } = ctx

  app.post('/api/personagens/:id/referencia/candidatas', (req, res) => {
    const { ficha, projeto } = ficha_ou_404(banco, req.params.id)
    if (!tem_ingles(ficha)) {
      throw new ErroOperacional(
        `${ficha.nome} não tem a descrição visual em inglês.`,
        'Traduza a ficha (ou escreva a descrição em inglês) e peça as candidatas de novo.',
        409,
      )
    }
    recusar_rodada_ativa(banco, ficha)
    garantir_kit_imagem(deps_modelos)
    res.status(202).json({ jobs: pedir_rodada(ctx, ficha, projeto) })
  })

  app.post('/api/personagens/:id/referencia/aprovar', async (req, res) => {
    const corpo = validar(esquema_aprovar, req.body ?? {})
    if (!corpo.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: corpo.problemas })
      return
    }
    const { ficha } = ficha_ou_404(banco, req.params.id)
    await aprovar_referencia(banco, resolver_workspace(), ficha.id, corpo.valor.indice)
    res.json({ personagem: obter_personagem(banco, ficha.projeto_id, ficha.id) })
  })

  app.delete('/api/personagens/:id/referencia', (req, res) => {
    const { ficha } = ficha_ou_404(banco, req.params.id)
    remover_referencia(banco, resolver_workspace(), ficha.id)
    res.json({ personagem: obter_personagem(banco, ficha.projeto_id, ficha.id) })
  })

  // Uma rodada para cada ficha sem referência aprovada, sem candidatas e sem job ativo. Sem o inglês, a ficha
  // vai em `puladas` com o motivo.
  app.post('/api/projetos/:id/referencias/candidatas', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Confira o id do projeto.', 404)
    garantir_kit_imagem(deps_modelos)
    const jobs: Job[] = []
    const puladas: Array<{ id: string; nome: string; motivo: string }> = []
    for (const ficha of listar_personagens(banco, projeto.id)) {
      const r = ficha.referencia
      if (r.aprovada || r.candidatas.length > 0 || r.gerando) continue
      if (!tem_ingles(ficha)) {
        puladas.push({ id: ficha.id, nome: ficha.nome, motivo: MOTIVO_SEM_INGLES })
        continue
      }
      jobs.push(...pedir_rodada(ctx, ficha, projeto))
    }
    res.status(202).json({ jobs, puladas })
  })
}
