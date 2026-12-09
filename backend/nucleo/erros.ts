// estabilizar-base · D4 · Erro operacional padronizado + middleware do Express.
// `mensagem` fica como campo próprio porque os jobs já a leem; `extras` carrega
// campos adicionais da resposta (ex.: `faltantes`, `interrompida_na_cena`).
import type { NextFunction, Request, Response } from 'express'

export class ErroOperacional extends Error {
  readonly mensagem: string
  readonly sugestao: string
  readonly status: number
  readonly extras?: Record<string, unknown>

  constructor(mensagem: string, sugestao: string, status = 422, extras?: Record<string, unknown>) {
    super(mensagem)
    this.name = 'ErroOperacional'
    this.mensagem = mensagem
    this.sugestao = sugestao
    this.status = status
    this.extras = extras
  }
}

// Último `app.use` de criar_servidor (4 argumentos: o Express o reconhece como erro).
export function tratar_erro(erro: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (erro instanceof ErroOperacional) {
    res.status(erro.status).json({ erro: erro.mensagem, sugestao: erro.sugestao, ...erro.extras })
    return
  }
  if (erro instanceof SyntaxError && (erro as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ erro: 'JSON inválido.' })
    return
  }
  console.error(erro)
  res.status(500).json({
    erro: 'Erro interno no servidor.',
    sugestao: 'Tente de novo; se persistir, veja o log da API.',
  })
}
