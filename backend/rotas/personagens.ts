// projetos-e-cast · T-5.1 · Rota de edição de personagem (spec personagens "Edição de personagem").
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import { validar_edicao_personagem } from '../contratos/esquema_personagem'
import { editar_personagem } from '../modulos/personagens'

export function registrar_rotas_personagens(app: Express, ctx: { banco: DatabaseSync }): void {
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
}
