// migrar-workspace · 3.3 (D5, D6, D7) · Rotas de troca de workspace: mover e abrir existente.
// No sucesso gravam o ponteiro (se houver `dir_dados`), respondem e pedem o reinício da API.
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import { z } from 'zod'
import { ErroOperacional } from '../modulos/erros'
import { gravar_ponteiro } from '../modulos/ponteiro_workspace'
import { abrir_workspace, mover_workspace } from '../modulos/trocar_workspace'

export interface ContextoRotasWorkspace {
  banco: DatabaseSync
  resolver_workspace: () => string
  dir_dados?: string
  reiniciar: () => void
}

const corpo_troca = z.object({
  caminho: z
    .string()
    .trim()
    .min(1)
    .refine((c) => path.isAbsolute(c), 'Use um caminho absoluto.'),
})

function ler_caminho(corpo: unknown): string {
  const lido = corpo_troca.safeParse(corpo)
  if (!lido.success) {
    throw new ErroOperacional(
      'Informe o caminho absoluto da pasta do workspace.',
      'Use um caminho completo, como D:\\Gangoy\\Workspace.',
      400,
    )
  }
  return lido.data.caminho
}

function jobs_ativos(banco: DatabaseSync): number {
  const linha = banco
    .prepare("SELECT COUNT(*) AS n FROM jobs WHERE status IN ('pendente', 'executando')")
    .get() as { n: number }
  return linha.n
}

export function registrar_rotas_workspace(app: Express, ctx: ContextoRotasWorkspace): void {
  app.post('/api/workspace/mover', (req, res) => {
    const destino = ler_caminho(req.body)
    if (jobs_ativos(ctx.banco) > 0) {
      throw new ErroOperacional(
        'Há jobs pendentes ou em execução.',
        'Espere os jobs terminarem ou cancele os jobs na fila e tente mover de novo.',
        409,
      )
    }
    const ponteiro = mover_workspace(ctx.banco, ctx.resolver_workspace(), destino)
    if (ctx.dir_dados !== undefined) gravar_ponteiro(ctx.dir_dados, ponteiro)
    res.json({ reiniciando: true, caminho: ponteiro.caminho })
    ctx.reiniciar()
  })

  app.post('/api/workspace/abrir', (req, res) => {
    const { caminho } = abrir_workspace(ler_caminho(req.body))
    if (ctx.dir_dados !== undefined) gravar_ponteiro(ctx.dir_dados, { caminho })
    res.json({ reiniciando: true, caminho })
    ctx.reiniciar()
  })
}
