// descobrir-canais · 5.1 · Rotas de tema e busca (spec radar-nichos: "Temas cadastrados", "Termos de
// busca sugeridos e revisados", "Custo de cota antes de buscar", "Busca de canais sob demanda" e "Busca
// sem API pelo yt-dlp"; design D3 e D5). A busca só nasce de um pedido do usuário: a rota cria a busca
// com a cópia dos termos e enfileira o job; quem chama a API (ou o yt-dlp) é o job. O detalhe do tema
// (ranking, histórico e variações) fica em `rotas_candidatos.ts`.
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import {
  esquema_pedido_busca, esquema_tema_entrada, IDIOMAS_RADAR,
  type FonteBusca, type RespostaBusca, type RespostaCusto, type RespostaJobRadar, type RespostaTema, type RespostaTemas, type Tema,
} from '../../compartilhado/contratos/radar'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { ErroOperacional } from '../nucleo/erros'
import type { RepoProvedores } from '../provedores/provedores'
import { erro_ferramenta, type CadastroReferencia } from '../referencias/cadastro_referencia'
import { criar_cota, estimar_custo } from './cota'
import { job_ativo, referencia_descobrir_canais } from './encadeamento'
import { NOME_JOB_DESCOBRIR_CANAIS, ler_chave_youtube } from './job_descobrir_canais'
import { MSG_SEM_CHAVE } from './youtube_api'
import { NOME_JOB_GERAR_TERMOS, referencia_gerar_termos } from './job_gerar_termos'
import { criar_radar, type Radar } from './radar'

export interface ContextoRotasRadar {
  banco: DatabaseSync
  resolver_workspace: () => string
  executor: Pick<ExecutorJobs, 'enfileirar'>
  provedores: Pick<RepoProvedores, 'valor'>
  cadastro: Pick<CadastroReferencia, 'ferramenta_pronta'>
  agora?: () => number
}

const tema_invalido = () =>
  new ErroOperacional(
    'Os dados do tema são inválidos.',
    'Informe o nome, de 1 a 10 palavras-chave, até 20 exclusões, o idioma (pt, en ou os dois) e até 10 termos de até 80 caracteres por idioma.',
    400,
  )
const nao_encontrado = () => new ErroOperacional('Tema não encontrado.', 'Atualize a lista do radar.', 404)

// Termos dos idiomas que o tema tem hoje (um idioma tirado do tema não entra na busca).
function termos_do_tema(tema: Tema): Tema['termos'] {
  return Object.fromEntries(IDIOMAS_RADAR.filter((i) => tema.idiomas.includes(i) && tema.termos[i]).map((i) => [i, tema.termos[i]]))
}

export function registrar_rotas_radar(app: Express, ctx: ContextoRotasRadar): void {
  const { banco } = ctx
  const radar = (): Radar => criar_radar({ banco, resolver_workspace: ctx.resolver_workspace })
  const exigir_tema = (id: string): Tema => radar().obter_tema(id) ?? (() => { throw nao_encontrado() })()

  app.get('/api/radar/temas', (_req, res) => {
    const r = radar()
    const temas = r.listar_temas().map((tema) => {
      const ultima = r.listar_buscas(tema.id).find((b) => b.estado === 'concluida')
      return { ...tema, ultima_busca: ultima ? { id: ultima.id, concluida_em: ultima.concluida_em, oportunidade: ultima.parecer?.oportunidade ?? null } : null }
    })
    res.json({ temas } satisfies RespostaTemas)
  })

  app.post('/api/radar/temas', (req, res) => {
    const dados = esquema_tema_entrada.safeParse(req.body)
    if (!dados.success) throw tema_invalido()
    res.status(201).json({ tema: radar().criar_tema(dados.data) } satisfies RespostaTema)
  })

  app.put('/api/radar/temas/:id', (req, res) => {
    const dados = esquema_tema_entrada.safeParse(req.body)
    if (!dados.success) throw tema_invalido()
    exigir_tema(req.params.id)
    res.json({ tema: radar().editar_tema(req.params.id, dados.data) } satisfies RespostaTema)
  })

  app.delete('/api/radar/temas/:id', (req, res) => {
    exigir_tema(req.params.id)
    radar().apagar_tema(req.params.id)
    res.status(204).end()
  })

  // A sugestão da IA só grava os termos do tema; nunca dispara a busca.
  app.post('/api/radar/temas/:id/termos', (req, res) => {
    const tema = exigir_tema(req.params.id)
    const referencia = referencia_gerar_termos(tema.id)
    const job =
      job_ativo(banco, NOME_JOB_GERAR_TERMOS, referencia, ['pendente', 'executando']) ??
      ctx.executor.enfileirar({ nome: NOME_JOB_GERAR_TERMOS, prioridade: 'batch', projeto_id: null, referencia, parametros: { tema_id: tema.id } })
    res.status(202).json({ job: { id: job.id, referencia: job.referencia } } satisfies RespostaJobRadar)
  })

  app.get('/api/radar/temas/:id/custo', (req, res) => {
    const tema = exigir_tema(req.params.id)
    const corpo: RespostaCusto = {
      custo: estimar_custo(termos_do_tema(tema), tema.idiomas),
      cota: criar_cota({ banco, agora: ctx.agora }).saldo(),
    }
    res.json(corpo)
  })

  app.post('/api/radar/temas/:id/buscar', async (req, res) => {
    const tema = exigir_tema(req.params.id)
    const pedido = esquema_pedido_busca.safeParse(req.body ?? {})
    if (!pedido.success) throw new ErroOperacional('A fonte da busca é inválida.', 'Use "api" ou "ytdlp", ou deixe em branco.', 400)
    const termos = termos_do_tema(tema)
    const custo = estimar_custo(termos, tema.idiomas)
    if (custo.buscas === 0) throw new ErroOperacional('O tema não tem termos de busca.', 'Gere os termos ou escreva-os antes de buscar.', 400)
    const referencia = referencia_descobrir_canais(tema.id)
    if (job_ativo(banco, NOME_JOB_DESCOBRIR_CANAIS, referencia, ['pendente', 'executando'])) {
      throw new ErroOperacional('Já há uma busca em andamento para este tema.', 'Espere a busca terminar para pedir outra.', 409)
    }

    const tem_chave = (await ler_chave_youtube(ctx.provedores)) !== null
    const fonte: FonteBusca = pedido.data.fonte ?? (tem_chave ? 'api' : 'ytdlp')
    if (fonte === 'api') {
      if (!tem_chave) throw new ErroOperacional(MSG_SEM_CHAVE, 'Salve a chave em Configurações ou use a busca sem a API.', 409)
      const cota = criar_cota({ banco, agora: ctx.agora }).saldo()
      if (cota.esgotada || custo.buscas > cota.buscas.saldo || custo.unidades > cota.unidades.saldo) {
        throw new ErroOperacional(
          cota.esgotada
            ? 'O YouTube informou que a cota diária da API acabou.'
            : `A cota diária da API não cobre esta busca: ela precisa de ${custo.buscas} buscas e ${custo.unidades} unidades, e sobram ${cota.buscas.saldo} e ${cota.unidades.saldo}.`,
          'Use "Buscar sem a API" ou espere a cota zerar (meia-noite do fuso do Pacífico).',
          409,
          { custo, cota },
        )
      }
    } else if (!(await ctx.cadastro.ferramenta_pronta())) {
      throw pedido.data.fonte
        ? erro_ferramenta()
        : new ErroOperacional(
            'Não há como buscar canais: faltam a API key do YouTube e a ferramenta de download.',
            'Cadastre a API key do YouTube em Configurações ou instale o download de vídeos em Sistema.',
            409,
          )
    }

    const busca = radar().criar_busca(tema.id, { termos, fonte, custo_estimado: fonte === 'api' ? custo : null })
    const job = ctx.executor.enfileirar({ nome: NOME_JOB_DESCOBRIR_CANAIS, prioridade: 'batch', projeto_id: null, referencia, parametros: { busca_id: busca.id } })
    res.status(202).json({ busca, job: { id: job.id, referencia: job.referencia } } satisfies RespostaBusca)
  })
}
