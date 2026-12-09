// documento-por-paginas · 1.4 · D4 e D5 · Upload cru do documento da história, com recorte por páginas, e análise prévia.
// O `express.raw` vale só nestas rotas; o `express.json()` global ignora `application/octet-stream`.
import type { DatabaseSync } from 'node:sqlite'
import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import { ErroOperacional } from '../modulos/erros'
import { extrair_paginas, LIMITE_RECORTE, recortar, resolver_intervalo } from '../modulos/documento'
import { obter_projeto } from '../modulos/projetos'

export interface ContextoRotasDocumento {
  banco: DatabaseSync
}

const LIMITE_CORPO = '50mb'
const TAMANHO_INICIO = 200

// Corpo acima do limite vira 413 no formato padrão (o `tratar_erro` só conhece ErroOperacional).
function traduzir_corpo_grande(erro: unknown, _req: Request, _res: Response, next: NextFunction): void {
  if ((erro as { type?: string } | null)?.type === 'entity.too.large') {
    next(new ErroOperacional('O arquivo passa de 50 MB.', 'Envie um documento menor (máximo de 50 MB).', 413))
    return
  }
  next(erro)
}

function ler_nome(req: Request): string {
  const nome = typeof req.query.nome === 'string' ? req.query.nome.trim() : ''
  if (!nome) {
    throw new ErroOperacional('Informe o nome do arquivo.', 'Envie o parâmetro "nome" na URL (?nome=historia.pdf).', 400)
  }
  return nome
}

// Query vazia ("") conta como ausente.
function ler_pagina(req: Request, campo: string): string | undefined {
  const v = req.query[campo]
  return typeof v === 'string' && v.trim() !== '' ? v : undefined
}

function ler_bytes(req: Request): Buffer {
  return Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
}

export function registrar_rotas_documento(app: Express, ctx: ContextoRotasDocumento): void {
  const { banco } = ctx
  const caminho = '/api/projetos/:id/documento'
  const corpo_cru = express.raw({ type: () => true, limit: LIMITE_CORPO })

  const exigir_projeto = (id: string): void => {
    if (!obter_projeto(banco, id)) {
      throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.', 404)
    }
  }

  app.post(caminho, corpo_cru, traduzir_corpo_grande, async (req: Request<{ id: string }>, res: Response) => {
    exigir_projeto(req.params.id)
    const nome = ler_nome(req)
    const paginas = await extrair_paginas(nome, ler_bytes(req))
    const intervalo = resolver_intervalo(paginas, ler_pagina(req, 'pagina_inicio'), ler_pagina(req, 'pagina_fim'))
    const texto = recortar(paginas, intervalo, LIMITE_RECORTE)
    const id = req.params.id
    banco.exec('BEGIN')
    try {
      banco.prepare('DELETE FROM documento_paginas WHERE projeto_id = ?').run(id)
      const inserir = banco.prepare('INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, ?, ?, ?)')
      for (const p of paginas) inserir.run(id, p.numero, p.rotulo, p.texto)
      banco
        .prepare(
          'UPDATE projetos SET documento_historia = ?, documento_nome = ?, documento_paginas_total = ?, documento_pagina_inicio = ?, documento_pagina_fim = ? WHERE id = ?',
        )
        .run(texto, nome, paginas.length, intervalo.inicio, intervalo.fim, id)
      banco.exec('COMMIT')
    } catch (e) {
      banco.exec('ROLLBACK')
      throw e
    }
    res.json({ nome, caracteres: texto.length, paginas: paginas.length, pagina_inicio: intervalo.inicio, pagina_fim: intervalo.fim })
  })

  app.delete(caminho, (req, res) => {
    exigir_projeto(req.params.id)
    banco.exec('BEGIN')
    try {
      banco.prepare('DELETE FROM documento_paginas WHERE projeto_id = ?').run(req.params.id)
      banco
        .prepare(
          'UPDATE projetos SET documento_historia = NULL, documento_nome = NULL, documento_paginas_total = NULL, documento_pagina_inicio = NULL, documento_pagina_fim = NULL WHERE id = ?',
        )
        .run(req.params.id)
      banco.exec('COMMIT')
    } catch (e) {
      banco.exec('ROLLBACK')
      throw e
    }
    res.json({ ok: true })
  })

  // Análise sem estado (D4): lê o arquivo com as regras do upload e não grava nada.
  app.post('/api/documentos/analisar', corpo_cru, traduzir_corpo_grande, async (req: Request, res: Response) => {
    const nome = ler_nome(req)
    const paginas = await extrair_paginas(nome, ler_bytes(req))
    const com_rotulos = paginas.some((p) => p.rotulo !== null)
    res.json({
      nome,
      paginas: paginas.length,
      numeracao: com_rotulos ? 'rotulos' : 'posicao',
      rotulos: com_rotulos ? paginas.map((p) => p.rotulo ?? '') : null,
      inicios: paginas.map((p) => p.texto.slice(0, TAMANHO_INICIO)),
      tamanhos: paginas.map((p) => p.texto.length),
    })
  })
}
