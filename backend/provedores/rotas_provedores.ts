// configuracao-provedores · 1.3 · Rotas de provedores (design D5).
// GET lista o registro mascarado; PUT grava os campos enviados e devolve o provedor salvo
// (só ele, já mascarado); DELETE remove um campo e também devolve o provedor. Nenhuma rota
// registra corpo nem chave em log: erros de cifra viram mensagens fixas em pt-BR.
// vozes-padrao · 3.2 · A rota de teste do ElevenLabs saiu.
import type { Express, Request, Response } from 'express'
import { REGISTRO_PROVEDORES, type ProvedorListado, type RepoProvedores } from '../modulos/provedores'
import {
  CONTA_NAO_CONECTADA,
  esquema_salvar_provedor,
  type ProvedorListadoApi,
} from '../../compartilhado/contratos/provedores'

export interface ContextoRotasProvedores {
  repo: RepoProvedores
}

const PREFIXO_ERRO_CIFRA = 'Não foi possível cifrar'

// Acrescenta o estado da conta do YouTube (a conexão OAuth chega na `publicacao-automatica`).
function com_conta(p: ProvedorListado): ProvedorListadoApi {
  return p.id === 'youtube' ? { ...p, conta: CONTA_NAO_CONECTADA } : p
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
  const { repo } = ctx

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
}
