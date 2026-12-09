// estudio-base · 1.3 · D8 · Rotas dos canais (spec canais: "Cadastro do canal", "Séries do canal" e
// "Referências do canal"), mais o logo da "Marca do canal" (1.4, D7). A regra fica em `backend/modulos/canais.ts`; aqui só validação e resposta.
// Erros do módulo (ErroOperacional 400/404/409) seguem para `tratar_erro`.
import type { DatabaseSync } from 'node:sqlite'
import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import { z } from 'zod'
import path from 'node:path'
import { ErroOperacional } from '../modulos/erros'
import {
  caminho_logo, criar_canal, editar_canal, excluir_canal, ler_canal, listar_canais, trocar_logo,
  vincular_referencias,
} from '../modulos/canais'
import { obter_projeto } from '../modulos/projetos'
import { validar_canal_criacao, validar_canal_edicao } from '../contratos/esquema_canal'
import { validar } from '../contratos/validar'

export interface ContextoRotasCanais {
  banco: DatabaseSync
  // estudio-base · 1.4 · D7 · Workspace atual (o logo fica em `<workspace>/canais/<id>/`).
  resolver_workspace: () => string
}

// D7 · Corpo bruto só na rota do logo, com limite de 2 MB. O 413 do body-parser vira 400 (a spec
// pede 400 para arquivo grande), com mensagem clara; outros erros seguem para `tratar_erro`.
const LIMITE_LOGO = '2mb'
const ler_bruto = express.raw({ type: () => true, limit: LIMITE_LOGO })
function corpo_logo(req: Request, res: Response, next: NextFunction): void {
  ler_bruto(req, res, (erro?: unknown) => {
    if ((erro as { type?: string } | undefined)?.type === 'entity.too.large') {
      res.status(400).json({ erro: 'O logo passa de 2 MB.', sugestao: 'Envie uma imagem PNG, JPEG ou WebP de até 2 MB.' })
      return
    }
    next(erro)
  })
}

const esquema_ids = z.object({ ids: z.array(z.string().min(1)) }).strict()

const nao_encontrado = () => new ErroOperacional('Canal não encontrado.', 'Verifique o ID do canal.', 404)

export function registrar_rotas_canais(app: Express, { banco, resolver_workspace }: ContextoRotasCanais): void {
  const exigir = (id: string) => ler_canal(banco, id) ?? (() => { throw nao_encontrado() })()

  app.get('/api/canais', (_req, res) => {
    res.json({ canais: listar_canais(banco) })
  })

  app.post('/api/canais', (req, res) => {
    const r = validar_canal_criacao(req.body)
    if (!r.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: r.problemas })
      return
    }
    res.status(201).json({ canal: criar_canal(banco, r.valor) })
  })

  app.get('/api/canais/:id', (req, res) => {
    res.json({ canal: exigir(req.params.id) })
  })

  app.put('/api/canais/:id', (req, res) => {
    const r = validar_canal_edicao(req.body)
    if (!r.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: r.problemas })
      return
    }
    res.json({ canal: editar_canal(banco, req.params.id, r.valor) })
  })

  app.delete('/api/canais/:id', (req, res) => {
    excluir_canal(banco, req.params.id, resolver_workspace())
    res.status(204).end()
  })

  // D7 · Logo: tipo pela assinatura (PNG, JPEG ou WebP); `marca.logo` = `canais/<id>/logo.<ext>`.
  app.put('/api/canais/:id/logo', corpo_logo, (req, res) => {
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
    res.json({ canal: trocar_logo(banco, resolver_workspace(), String(req.params.id), bytes) })
  })

  app.get('/api/canais/:id/logo', (req, res, next) => {
    const arquivo = caminho_logo(banco, resolver_workspace(), req.params.id)
    if (!arquivo) {
      res.status(404).json({ erro: 'O canal não tem logo.' })
      return
    }
    res.type(path.extname(arquivo))
    res.sendFile(arquivo, (erro) => { if (erro) next(erro) })
  })

  // Séries (projetos) do canal, da mais recente para a mais antiga.
  app.get('/api/canais/:id/series', (req, res) => {
    exigir(req.params.id)
    const ids = banco
      .prepare('SELECT id FROM projetos WHERE canal_id = ? ORDER BY atualizado_em DESC, criado_em DESC')
      .all(req.params.id) as Array<{ id: string }>
    res.json({ series: ids.map((l) => obter_projeto(banco, l.id)).filter((p) => p !== null) })
  })

  app.put('/api/canais/:id/referencias', (req, res) => {
    const r = validar(esquema_ids, req.body)
    if (!r.valido) {
      res.status(400).json({ erro: 'Dados inválidos.', problemas: r.problemas })
      return
    }
    res.json({ canal: vincular_referencias(banco, req.params.id, r.valor.ids) })
  })
}
