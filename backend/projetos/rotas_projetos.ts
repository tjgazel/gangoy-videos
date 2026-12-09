// estudio-shell-ui · Router de projetos (design §3). Hoje só a rota `pipeline`;
// `carregar_projeto` guarda o projeto em `res.locals.projeto` ou responde 404 via `tratar_erro`.
import { Router, type NextFunction, type Request, type Response } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { ErroOperacional } from '../modulos/erros'
import { obter_projeto } from '../modulos/projetos'
import { calcular_pipeline } from '../modulos/servico_estado_projeto'

export interface DepsRouterProjetos {
  banco: DatabaseSync
  resolver_workspace: () => string
}

export function criar_router_projetos(deps: DepsRouterProjetos): Router {
  const router = Router()

  function carregar_projeto(req: Request, res: Response, next: NextFunction): void {
    const projeto = obter_projeto(deps.banco, String(req.params.id))
    if (!projeto) {
      next(new ErroOperacional('Projeto não encontrado.', 'Confira o id do projeto.', 404))
      return
    }
    res.locals.projeto = projeto
    next()
  }

  router.get('/:id/pipeline', carregar_projeto, (_req, res) => {
    res.json(calcular_pipeline(deps.banco, res.locals.projeto.id, deps.resolver_workspace()))
  })

  return router
}
