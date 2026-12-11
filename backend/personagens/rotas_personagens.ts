// projetos-e-cast · T-5.1 · Rota de edição de personagem (spec personagens "Edição de personagem").
// vozes-automaticas · 4.1 (D10) · Botão "Gerar voz" do cartão: enfileira o job `criar_voz_personagem` (interativo).
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import { ErroOperacional } from '../nucleo/erros'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { ERRO_VOXCPM_AUSENTE, SUGESTAO_VOXCPM_AUSENTE } from '../voz/provedor_voxcpm'
import type { RespostaVozAutomatica } from '../../compartilhado/contratos/personagem'
import { validar_edicao_personagem } from './esquema_personagem'
import { editar_personagem } from './personagens'

export interface ContextoRotasPersonagens {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  // VoxCPM2 pronto para sintetizar (sonda do servidor).
  pronto: () => boolean | Promise<boolean>
}

export function registrar_rotas_personagens(app: Express, ctx: ContextoRotasPersonagens): void {
  app.patch('/api/personagens/:id', (req, res) => {
    const resultado = validar_edicao_personagem(req.body ?? {})
    if (!resultado.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: resultado.problemas })
      return
    }
    // ErroOperacional (409) sobe para o tratador de erros do servidor.
    const personagem = editar_personagem(ctx.banco, req.params.id, resultado.valor)
    if (!personagem) {
      res.status(404).json({ erro: 'Personagem não encontrado.', sugestao: 'Atualize a lista de personagens.' })
      return
    }
    res.json({ personagem })
  })

  app.post('/api/personagens/:id/voz-automatica', async (req, res) => {
    const linha = ctx.banco
      .prepare("SELECT id, projeto_id, voz, genero, coalesce(tipo, 'personagem') AS tipo FROM personagens WHERE id = ?")
      .get(req.params.id) as { id: string; projeto_id: string; voz: string | null; genero: string | null; tipo: string } | undefined
    if (!linha) {
      res.status(404).json({ erro: 'Personagem não encontrado.', sugestao: 'Atualize a lista de personagens.' })
      return
    }
    if (linha.tipo !== 'personagem' || !linha.genero) {
      throw new ErroOperacional('Só um personagem com gênero recebe voz.', 'Defina o gênero do personagem e tente de novo.', 422)
    }
    let pronto = false
    try { pronto = Boolean(await ctx.pronto()) } catch { /* motor ausente */ }
    if (!pronto) throw new ErroOperacional(ERRO_VOXCPM_AUSENTE, SUGESTAO_VOXCPM_AUSENTE, 503)
    const referencia = `voz_auto:${linha.id}`
    const ativo = ctx.banco.prepare("SELECT 1 FROM jobs WHERE referencia = ? AND status IN ('pendente', 'executando') LIMIT 1").get(referencia)
    if (ativo) throw new ErroOperacional('Já há uma voz sendo gerada para este personagem.', 'Espere o fim do job na fila ou cancele-o.', 409)
    const voz = linha.voz?.trim() ?? ''
    const job = ctx.executor.enfileirar({
      nome: 'criar_voz_personagem',
      prioridade: 'interativo',
      projeto_id: linha.projeto_id,
      referencia,
      parametros: {
        projeto_id: linha.projeto_id,
        personagem_id: linha.id,
        voz_anterior: voz === '' ? null : voz,
        origem: 'usuario',
        workspace: ctx.resolver_workspace(),
      },
    })
    const corpo = { job } as unknown as RespostaVozAutomatica
    res.status(202).json(corpo)
  })
}
