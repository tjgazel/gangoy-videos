// imagem-real-por-cena · 1.3 (D2) · Rotas de modelos: catálogo com estado de instalação e
// instalação em segundo plano (202) com progresso pelo evento SSE `modelo_progresso`.
import type { Express } from 'express'
import type { BarramentoEventos } from '../modulos/barramento_eventos'
import {
  CATALOGO,
  estado_modelo,
  instalar_modelo,
  modelo_baixando,
  type DepsModelos,
} from '../modulos/catalogo_modelos'
import { ErroOperacional } from '../modulos/erros'
import { listar_visuais } from '../modulos/visuais'
import { config_padrao } from '../config'
import type { CatalogoModelos, EstadoModeloApi, RespostaInstalarModelo } from '../../compartilhado/contratos/modelos'

export interface ContextoRotasModelos {
  barramento: BarramentoEventos
  deps_modelos?: DepsModelos
}

export function registrar_rotas_modelos(app: Express, ctx: ContextoRotasModelos): void {
  const deps = ctx.deps_modelos ?? {}
  const catalogo = deps.catalogo ?? CATALOGO
  const raiz = deps.raiz ?? config_padrao().raiz_app

  async function estado_de(id: string): Promise<EstadoModeloApi> {
    if (modelo_baixando(id, raiz)) return 'baixando'
    return estado_modelo(id, deps)
  }

  app.get('/api/modelos/catalogo', async (_req, res) => {
    const modelos = await Promise.all(
      catalogo.map(async (m) => ({
        id: m.id,
        nome: m.nome,
        tipo: m.tipo,
        ...(m.pacote ? { pacote: m.pacote } : {}),
        arquivo: m.arquivo,
        tamanho_bytes: m.tamanho_bytes,
        url: m.url,
        ...(m.descricao ? { descricao: m.descricao } : {}),
        ...(m.licenca ? { licenca: m.licenca } : {}),
        gatilho: m.gatilho ?? null,
        estado: await estado_de(m.id),
      })),
    )
    const corpo: CatalogoModelos = { modelos }
    res.json(corpo)
  })

  app.get('/api/visuais', async (_req, res) => {
    res.json({ visuais: await listar_visuais({ raiz, catalogo }) })
  })

  app.post('/api/modelos/:id/instalar', async (req, res) => {
    const id = req.params.id
    if (!catalogo.some((m) => m.id === id)) {
      throw new ErroOperacional(
        `Modelo "${id}" não existe no catálogo.`,
        'Use um id listado em GET /api/modelos/catalogo.',
        404,
      )
    }
    const estado = await estado_de(id)
    if (estado === 'instalado') {
      const corpo: RespostaInstalarModelo = { id, estado: 'instalado' }
      res.status(200).json(corpo)
      return
    }
    if (estado === 'ausente') {
      // Em segundo plano: o resultado final chega pelo SSE (`concluido` ou `erro`).
      void instalar_modelo(id, deps, (p) => ctx.barramento.emitir('modelo_progresso', p))
    }
    const corpo: RespostaInstalarModelo = { id, estado: 'baixando' }
    res.status(202).json(corpo)
  })
}
