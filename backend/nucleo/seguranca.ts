// endurecer-app · 3.1 · Middleware de token de sessão e origem (D1 a D3).
// Origem fora da lista → 403 (antes do token); token em `X-Gangoy-Token` (ou `?t=` só em
// GET /api/eventos, GET /api/midia/* e GET /api/referencias/:id/quadros/:video/:arquivo) → 401 se ausente ou diferente. Só o preflight passa sem token.
import { createHash, timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, RequestHandler, Response } from 'express'

export interface ConfigSeguranca {
  token: string
  origens_permitidas: string[]
}

const HEADER_TOKEN = 'x-gangoy-token'

// Comparação em tempo constante; o hash iguala o tamanho para o timingSafeEqual não lançar.
function tokens_iguais(recebido: string, esperado: string): boolean {
  const a = createHash('sha256').update(recebido).digest()
  const b = createHash('sha256').update(esperado).digest()
  return timingSafeEqual(a, b)
}

// estudar-referencias · 4.2 · Os quadros da ficha também vão em <img>, que não manda header.
const RE_QUADRO_REFERENCIA = /^\/api\/referencias\/[^/]+\/quadros\/[^/]+\/[^/]+$/
// estudio-base · 4.1 · O logo do canal também é mostrado em <img>.
const RE_LOGO_CANAL = /^\/api\/canais\/[^/]+\/logo$/
// descobrir-canais · As thumbnails do ranking do radar também vão em <img>.
const RE_THUMB_RADAR = /^\/api\/radar\/temas\/[^/]+\/thumbs\/[^/]+\/[^/]+$/

function aceita_token_na_query(req: Request): boolean {
  if (req.method !== 'GET') return false
  return req.path === '/api/eventos' || req.path.startsWith('/api/midia/') || RE_QUADRO_REFERENCIA.test(req.path) || RE_LOGO_CANAL.test(req.path) || RE_THUMB_RADAR.test(req.path)
}

function extrair_token(req: Request): string | null {
  const header = req.headers[HEADER_TOKEN]
  if (typeof header === 'string' && header !== '') return header
  if (aceita_token_na_query(req)) {
    const t = req.query.t
    if (typeof t === 'string' && t !== '') return t
  }
  return null
}

export function criar_seguranca(config: ConfigSeguranca): RequestHandler {
  const permitidas = new Set(config.origens_permitidas)
  return (req: Request, res: Response, next: NextFunction): void => {
    const origem = req.headers.origin
    if (typeof origem === 'string') {
      if (!permitidas.has(origem)) {
        res.status(403).json({
          erro: 'Origem não permitida.',
          sugestao: 'Use o app Gangoy Vídeos para acessar esta API.',
        })
        return
      }
      res.setHeader('Access-Control-Allow-Origin', origem)
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,POST,PATCH,DELETE,OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Gangoy-Token')
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end()
      return
    }
    const recebido = extrair_token(req)
    if (recebido === null || !tokens_iguais(recebido, config.token)) {
      res.status(401).json({
        erro: 'Sessão não autorizada.',
        sugestao: 'Abra o app Gangoy Vídeos para usar esta API.',
      })
      return
    }
    next()
  }
}
