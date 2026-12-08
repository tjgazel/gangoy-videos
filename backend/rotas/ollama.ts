// projetos-e-cast · 4.1 (D-8) · GET /api/ollama/modelos: modelos instalados no Ollama para o
// seletor do wizard. A rota antiga `/api/modelos` (catálogo de modelos de imagem) não muda.
import type { Express } from 'express'
import { ErroOperacional } from '../modulos/erros'
import { listar_modelos, obter_versao, type ModeloOllama } from '../modulos/servico_ollama'

export interface ContextoRotasOllama {
  url_ollama: string
}

export function registrar_rotas_ollama(app: Express, ctx: ContextoRotasOllama): void {
  app.get('/api/ollama/modelos', async (_req, res) => {
    if ((await obter_versao(ctx.url_ollama)) === null) {
      throw new ErroOperacional(
        'O Ollama não está respondendo.',
        'Ligue o Ollama em Sistema → Ferramentas e tente de novo.',
        503,
      )
    }
    const modelos = await listar_modelos(ctx.url_ollama)
    const ordenados: ModeloOllama[] = [...modelos].sort((a, b) => a.nome.localeCompare(b.nome))
    res.json({ modelos: ordenados })
  })
}
