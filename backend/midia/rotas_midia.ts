// imagem-real-por-cena · 2.3 · D9 · Rota de mídia: GET /api/midia/:id/*caminho serve imagem, vídeo
// e áudio só de dentro de `projetos/<alias>/`. Segurança: 400 para `..`, `.`, segmento vazio, `\`, `:`
// ou byte nulo e para o que escapar da pasta; 415 para extensão fora da lista; 404 para ausente.
// `res.sendFile` (pacote `send`) cuida de `Range`, 206 e 416.
import path from 'node:path'
import { statSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import { pasta_projeto } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import { obter_projeto } from '../projetos/projetos'

export interface ContextoRotasMidia {
  banco: DatabaseSync
  resolver_workspace: () => string
}

export const TIPOS_MIDIA: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  // episodio-editavel: legenda e áudio gravados ao lado do vídeo final.
  '.m4a': 'audio/mp4',
  '.srt': 'application/x-subrip; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
}

const SUGESTAO_CAMINHO = 'Peça um arquivo de mídia dentro da pasta do projeto, como cena_1/imagem.png.'

function segmento_invalido(s: string): boolean {
  return s === '' || s === '.' || s === '..' || s.includes('\\') || s.includes(':') || s.includes('\0')
}

export function registrar_rotas_midia(app: Express, ctx: ContextoRotasMidia): void {
  const { banco, resolver_workspace } = ctx

  app.get('/api/midia/:id/*caminho', (req, res) => {
    const bruto = (req.params as Record<string, unknown>).caminho
    const segmentos: string[] = Array.isArray(bruto) ? (bruto as string[]) : [String(bruto ?? '')]
    if (segmentos.length === 0 || segmentos.some(segmento_invalido)) {
      throw new ErroOperacional('Caminho de mídia inválido.', SUGESTAO_CAMINHO, 400)
    }

    const projeto = obter_projeto(banco, String(req.params.id))
    if (!projeto) {
      throw new ErroOperacional('Projeto não encontrado.', 'Confira o id do projeto.', 404)
    }

    const raiz = path.resolve(pasta_projeto(resolver_workspace(), projeto.alias))
    const alvo = path.resolve(raiz, ...segmentos)
    if (!alvo.startsWith(raiz + path.sep)) {
      throw new ErroOperacional('Caminho de mídia inválido.', SUGESTAO_CAMINHO, 400)
    }

    const tipo = TIPOS_MIDIA[path.extname(alvo).toLowerCase()]
    if (!tipo) {
      throw new ErroOperacional(
        'Tipo de arquivo não permitido.',
        'Só são servidos png, jpg, jpeg, webp, mp4, wav, mp3, m4a, srt e vtt.',
        415,
      )
    }

    let arquivo_existe = false
    try {
      arquivo_existe = statSync(alvo).isFile()
    } catch {
      arquivo_existe = false
    }
    if (!arquivo_existe) {
      throw new ErroOperacional('Arquivo de mídia não encontrado.', 'Gere a mídia da cena primeiro.', 404)
    }

    res.setHeader('Content-Type', tipo)
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(path.relative(raiz, alvo), { root: raiz, dotfiles: 'deny', cacheControl: false }, (erro) => {
      if (erro && !res.headersSent) {
        res.status(404).json({ erro: 'Arquivo de mídia não encontrado.', sugestao: 'Gere a mídia da cena primeiro.' })
      }
    })
  })
}
