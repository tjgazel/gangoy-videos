// configuracao-provedores · 1.3 · Rotas de provedores (design D5).
// GET lista o registro mascarado; PUT grava os campos enviados e devolve o provedor salvo
// (só ele, já mascarado); DELETE remove um campo e também devolve o provedor; POST testar
// lista as vozes do ElevenLabs com o cliente injetável. Nenhuma rota registra corpo nem
// chave em log: erros de cifra e de rede viram mensagens fixas em pt-BR.
import type { Express, Request, Response } from 'express'
import { REGISTRO_PROVEDORES, type ProvedorListado, type RepoProvedores } from '../modulos/provedores'
import { cliente_http_real, listar_vozes_elevenlabs, type ClienteHttp, type RespostaHttp } from '../modulos/elevenlabs'
import {
  CONTA_NAO_CONECTADA,
  MENSAGENS_TESTE_CONEXAO,
  esquema_salvar_provedor,
  type ProvedorListadoApi,
  type RespostaTesteConexao,
} from '../../compartilhado/contratos/provedores'

export interface ContextoRotasProvedores {
  repo: RepoProvedores
  cliente_eleven?: ClienteHttp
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
  const cliente = ctx.cliente_eleven ?? cliente_http_real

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

  app.post('/api/provedores/elevenlabs/testar', async (_req: Request, res: Response) => {
    const chave = await repo.valor('elevenlabs', 'api_key')
    if (typeof chave.valor !== 'string' || chave.valor.trim() === '') {
      const r: RespostaTesteConexao = { ok: false, mensagem: MENSAGENS_TESTE_CONEXAO.sem_chave }
      res.json(r)
      return
    }
    // Espia o status HTTP para separar chave recusada de falha de rede sem ler mensagens.
    let status: number | null = null
    const espiao: ClienteHttp = async (url, init) => {
      const resposta: RespostaHttp = await cliente(url, init)
      status = resposta.status
      return resposta
    }
    let r: RespostaTesteConexao
    try {
      const vozes = await listar_vozes_elevenlabs(espiao, chave.valor)
      r = { ok: true, mensagem: MENSAGENS_TESTE_CONEXAO.ok, vozes: vozes.length }
    } catch {
      const recusada = status === 401 || status === 403
      r = { ok: false, mensagem: recusada ? MENSAGENS_TESTE_CONEXAO.chave_invalida : MENSAGENS_TESTE_CONEXAO.sem_conexao }
    }
    res.json(r)
  })
}
