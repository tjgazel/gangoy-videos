// modelo-padrao · D5, D7 · GET /api/ollama/modelos (modelos com visão, aviso de VRAM, sugestão e escolhido)
// e PUT /api/ollama/modelo (único caminho que grava o modelo de IA do sistema).
import type { Express } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { ErroOperacional } from '../nucleo/erros'
import type { ListaModelosIa } from '../../compartilhado/contratos/modelo_ia'
import { capacidades_modelo, listar_modelos, obter_versao } from './servico_ollama'
import { gravar_modelo_do_sistema, ler_modelo_do_sistema, montar_lista_modelos } from './modelo_sistema'

export interface ContextoRotasOllama {
  url_ollama: string
  banco: DatabaseSync
  // VRAM total da maior placa (null sem placa detectada); a mesma fonte de GET /api/recursos.
  vram_total_gb: () => number | null
}

export function registrar_rotas_ollama(app: Express, ctx: ContextoRotasOllama): void {
  async function montar(): Promise<ListaModelosIa> {
    if ((await obter_versao(ctx.url_ollama)) === null) {
      throw new ErroOperacional(
        'O Ollama não está respondendo.',
        'Ligue o Ollama em Sistema → Ferramentas e tente de novo.',
        503,
      )
    }
    const instalados = await listar_modelos(ctx.url_ollama)
    const com_visao = await Promise.all(
      instalados.map(async (m) => ({
        ...m,
        visao: (await capacidades_modelo(m.nome, ctx.url_ollama)).includes('vision'),
      })),
    )
    return montar_lista_modelos(com_visao, ctx.vram_total_gb(), ler_modelo_do_sistema(ctx.banco))
  }

  app.get('/api/ollama/modelos', async (_req, res) => {
    res.json(await montar())
  })

  app.put('/api/ollama/modelo', async (req, res) => {
    const modelo = (req.body as { modelo?: unknown } | undefined)?.modelo
    if (typeof modelo !== 'string' || modelo.trim() === '') {
      throw new ErroOperacional('Informe o modelo de IA.', 'Envie { "modelo": "<nome>" } com um modelo instalado.', 400)
    }
    const lista = await montar()
    if (!lista.modelos.some((m) => m.nome === modelo)) {
      throw new ErroOperacional(
        'Esse modelo não está instalado ou não tem visão.',
        'Escolha na lista um modelo com visão instalado no Ollama.',
        422,
      )
    }
    gravar_modelo_do_sistema(ctx.banco, modelo)
    res.json({ ...lista, escolhido: modelo, escolhido_instalado: true })
  })
}
