// narracao-primeiro · 4.5 · D4 · Rotas da linha do tempo do episódio (montagem síncrona, sem job).
//   GET   /api/projetos/:id/episodios/:n/linha-do-tempo  → 200 { linha_do_tempo, ajustes, desatualizada, pendencias } | 404
//   POST  .../linha-do-tempo                              → 200 (monta e grava) | 422 { erro, sugestao, problemas } | 404
//   PATCH .../linha-do-tempo  { cortes?, estilo_legenda? } → 200 | 422 | 404
import type { Express, Request } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { agrupar_episodios } from '../montagem/montagem'
import type { FuncaoSondar } from '../nucleo/executar_ffmpeg'
import { ErroOperacional } from '../nucleo/erros'
import { obter_projeto } from '../projetos/projetos'
import { ajustar_linha_do_tempo, ler_linha_do_tempo, montar_e_gravar, type ContextoLinhaDoTempo } from './linhas_do_tempo'

export interface ContextoRotasLinhaDoTempo {
  banco: DatabaseSync
  resolver_workspace: () => string
  sondar?: FuncaoSondar
}

export function registrar_rotas_linha_do_tempo(app: Express, ctx: ContextoRotasLinhaDoTempo): void {
  const { banco } = ctx
  const sondar: FuncaoSondar = ctx.sondar ?? (async () => null)

  function resolver(req: Request) {
    const projeto = obter_projeto(banco, String(req.params.id))
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto.', 404)
    const episodio = Number(req.params.n)
    const ordens = agrupar_episodios(banco, projeto.id, projeto.num_cenas).por_episodio.get(episodio)
    if (!ordens) throw new ErroOperacional('Episódio não encontrado.', 'Verifique o número do episódio.', 404)
    const contexto: ContextoLinhaDoTempo = { banco, workspace: ctx.resolver_workspace(), sondar }
    return { projeto, episodio, ordens, contexto }
  }

  const caminho = '/api/projetos/:id/episodios/:n/linha-do-tempo'

  app.get(caminho, async (req, res) => {
    const { projeto, episodio, ordens, contexto } = resolver(req)
    const resposta = await ler_linha_do_tempo(contexto, projeto, episodio, ordens)
    if (!resposta) throw new ErroOperacional('Este episódio ainda não tem linha do tempo.', 'Monte a linha do tempo do episódio.', 404)
    res.json(resposta)
  })

  app.post(caminho, async (req, res) => {
    const { projeto, episodio, ordens, contexto } = resolver(req)
    res.json(await montar_e_gravar(contexto, projeto, episodio, ordens))
  })

  app.patch(caminho, async (req, res) => {
    const { projeto, episodio, ordens, contexto } = resolver(req)
    res.json(await ajustar_linha_do_tempo(contexto, projeto, episodio, ordens, req.body ?? {}))
  })
}
