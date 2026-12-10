// configuracao-provedores · 1.3 · Rotas de provedores (design D5).
// GET lista o registro mascarado; PUT grava os campos enviados e devolve o provedor salvo
// (só ele, já mascarado); DELETE remove um campo e também devolve o provedor. Nenhuma rota
// registra corpo nem chave em log: erros de cifra viram mensagens fixas em pt-BR.
// vozes-padrao · 3.2 · A rota de teste do ElevenLabs saiu.
import type { Express, Request, Response } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { REGISTRO_PROVEDORES, type ProvedorListado, type RepoProvedores } from './provedores'
import {
  CONTA_NAO_CONECTADA,
  esquema_salvar_provedor,
  type ProvedorListadoApi,
  type RespostaTestarYoutube,
} from '../../compartilhado/contratos/provedores'
import { criar_cota } from '../radar/cota'
import { criar_youtube_api, ErroYoutubeApi, MSG_SEM_CHAVE } from '../radar/youtube_api'

export interface ContextoRotasProvedores {
  repo: RepoProvedores
  // descobrir-canais · 2.4 · Consumo de cota no banco e rede injetáveis (testes).
  banco: DatabaseSync
  fetch_youtube?: typeof fetch
  agora?: () => number
}


const PREFIXO_ERRO_CIFRA = 'Não foi possível cifrar'

function configurado(p: ProvedorListado, campo: string): boolean {
  return p.campos.find((c) => c.id === campo)?.configurado ?? false
}

// Acrescenta o estado da conta do YouTube (a conexão OAuth chega na `publicacao-automatica`)
// e o das duas credenciais, em separado (descobrir-canais · 2.1).
function com_conta(p: ProvedorListado): ProvedorListadoApi {
  if (p.id !== 'youtube') return p
  return {
    ...p,
    conta: CONTA_NAO_CONECTADA,
    credenciais: {
      api_key: configurado(p, 'api_key'),
      oauth: configurado(p, 'client_id') && configurado(p, 'client_secret'),
    },
  }
}

function provedor_conhecido(id: string): boolean {
  return REGISTRO_PROVEDORES.some((p) => p.id === id)
}

function campo_conhecido(provedor: string, campo: string): boolean {
  return REGISTRO_PROVEDORES.some((p) => p.id === provedor && p.campos.some((c) => c.id === campo))
}

async function listar_api(repo: RepoProvedores): Promise<ProvedorListadoApi[]> {
  return (await repo.listar()).map(com_conta)
}

async function provedor_api(repo: RepoProvedores, id: string): Promise<ProvedorListadoApi | undefined> {
  return (await listar_api(repo)).find((p) => p.id === id)
}

function nao_encontrado(res: Response, mensagem: string): void {
  res.status(404).json({ erro: mensagem })
}

export function registrar_rotas_provedores(app: Express, ctx: ContextoRotasProvedores): void {
  const { repo, banco } = ctx

  app.get('/api/provedores', async (_req: Request, res: Response) => {
    res.json(await listar_api(repo))
  })

  app.put('/api/provedores/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id)
    if (!provedor_conhecido(id)) return nao_encontrado(res, 'Provedor não encontrado.')
    const corpo = esquema_salvar_provedor.safeParse(req.body)
    if (!corpo.success) {
      res.status(400).json({ erro: 'Envie um objeto com os campos do provedor (texto, número ou nulo).' })
      return
    }
    try {
      await repo.salvar(id, corpo.data)
    } catch (e: unknown) {
      const mensagem = e instanceof Error ? e.message : ''
      if (mensagem.startsWith(PREFIXO_ERRO_CIFRA)) {
        // A mensagem do repo já é fixa e não carrega a causa (que pode conter a chave).
        res.status(500).json({ erro: mensagem })
        return
      }
      res.status(400).json({ erro: mensagem || 'Não foi possível salvar o provedor.' })
      return
    }
    res.json(await provedor_api(repo, id))
  })

  app.delete('/api/provedores/:id/:campo', async (req: Request, res: Response) => {
    const id = String(req.params.id)
    const campo = String(req.params.campo)
    if (!campo_conhecido(id, campo)) return nao_encontrado(res, 'Provedor ou campo não encontrado.')
    repo.remover(id, campo)
    res.json(await provedor_api(repo, id))
  })

  // descobrir-canais · 2.4 · Uma leitura de 1 unidade com a chave resolvida (banco, depois ambiente).
  app.post('/api/provedores/youtube/testar', async (_req: Request, res: Response) => {
    const chave = await repo.valor('youtube', 'api_key')
    if (typeof chave.valor !== 'string' || chave.valor === '') {
      res.status(409).json({
        erro: chave.erro ?? MSG_SEM_CHAVE,
        sugestao: chave.erro ? 'Salve a API key de novo em Configurações.' : 'Salve a chave e teste de novo.',
      })
      return
    }
    const cota = criar_cota({ banco, agora: ctx.agora })
    const api = criar_youtube_api({ chave: chave.valor, fetch: ctx.fetch_youtube, ao_consumir: (c) => cota.registrar(c) })
    try {
      await api.testar_chave()
      res.json({ ok: true } satisfies RespostaTestarYoutube)
    } catch (e: unknown) {
      if (!(e instanceof ErroYoutubeApi)) throw e
      if (e.motivo === 'cota') cota.marcar_esgotada()
      res.json({ ok: false, erro: e.mensagem, sugestao: e.sugestao } satisfies RespostaTestarYoutube)
    }
  })
}
