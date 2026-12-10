// descobrir-canais · 5.3 · Rotas de candidato e comparação (spec radar-nichos: "Ranking por idioma",
// "Triagem automática e avulsa", "Evolução entre buscas", "Comparação de temas", "Estado do candidato" e
// "Candidato vira referência estudada"; design D10 e D11). O detalhe do tema traz o ranking por idioma
// com filtros, o histórico das buscas concluídas e as variações, tudo calculado na leitura.
import { readdirSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import {
  esquema_estado_candidato, esquema_filtros_ranking, IDIOMAS_RADAR, MAX_TEMAS_COMPARACAO, MIN_TEMAS_COMPARACAO,
  type Candidato, type CandidatoDetalhado, type DetalheTema, type FiltrosRanking, type RespostaCandidato, type RespostaComparacao,
  type RespostaEstudoCandidato, type RespostaJobRadar, type Tema,
} from '../../compartilhado/contratos/radar'
import { ler_canal, vincular_referencias } from '../canais/canais'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { pasta_radar_tema } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import type { CadastroReferencia } from '../referencias/cadastro_referencia'
import { criar_referencias } from '../referencias/referencias'
import { enfileirar_parecer, enfileirar_triagem, job_ativo } from './encadeamento'
import { NOME_JOB_AVALIAR_NICHO, referencia_avaliar_nicho } from './job_avaliar_nicho'
import { comparar_temas, evolucao_buscas, variacao_candidato } from './painel_nicho'
import { criar_radar, type Radar } from './radar'

export interface ContextoRotasCandidatos {
  banco: DatabaseSync
  resolver_workspace: () => string
  executor: Pick<ExecutorJobs, 'enfileirar'>
  cadastro: Pick<CadastroReferencia, 'cadastrar'>
}

const nao_encontrado = (o: string) => new ErroOperacional(`${o} não encontrado.`, 'Atualize a lista do radar.', 404)

function passa_nos_filtros(c: Candidato, f: FiltrosRanking): boolean {
  if (f.estado && c.estado !== f.estado) return false
  if (f.triagem && (c.triagem?.veredito ?? 'nao_avaliado') !== f.triagem) return false
  if (f.inscritos_min !== undefined && (c.inscritos === null || c.inscritos < f.inscritos_min)) return false
  if (f.inscritos_max !== undefined && (c.inscritos === null || c.inscritos > f.inscritos_max)) return false
  return true
}

// Os ids de `temas` chegam separados por vírgula, repetidos na query ou os dois.
function ids_dos_temas(query: unknown): string[] {
  const bruto = [query].flat().flatMap((v) => (typeof v === 'string' ? v.split(',') : []))
  return [...new Set(bruto.map((id) => id.trim()).filter(Boolean))]
}

export function registrar_rotas_candidatos(app: Express, ctx: ContextoRotasCandidatos): void {
  const { banco } = ctx
  const radar = (): Radar => criar_radar({ banco, resolver_workspace: ctx.resolver_workspace })
  const exigir_tema = (id: string): Tema => radar().obter_tema(id) ?? (() => { throw nao_encontrado('Tema') })()
  const exigir_candidato = (id: string): Candidato => radar().obter_candidato(id) ?? (() => { throw nao_encontrado('Candidato') })()
  const pasta_thumbs = (tema_id: string): string => path.join(pasta_radar_tema(ctx.resolver_workspace(), tema_id), 'thumbs')

  // Thumbnails baixadas pela triagem em `radar/<tema>/thumbs/<canal>/`, como URLs da rota de arquivo abaixo.
  function thumbnails_do(c: Candidato): string[] {
    try {
      return readdirSync(path.join(pasta_thumbs(c.tema_id), c.canal_yt_id))
        .filter((arquivo) => arquivo.toLowerCase().endsWith('.jpg'))
        .sort()
        .map((arquivo) => `/api/radar/temas/${c.tema_id}/thumbs/${c.canal_yt_id}/${arquivo}`)
    } catch {
      return [] // sem triagem ainda, a pasta não existe
    }
  }

  app.get('/api/radar/temas/:id', (req, res) => {
    const tema = exigir_tema(req.params.id)
    const filtros = esquema_filtros_ranking.safeParse(req.query)
    if (!filtros.success) {
      throw new ErroOperacional(
        'Os filtros do ranking são inválidos.',
        'Use estado (novo, salvo, descartado ou referencia), triagem (sim, nao, incerto ou nao_avaliado) e inscritos_min/inscritos_max como números inteiros.',
        400,
      )
    }
    const r = radar()
    const candidatos = r.listar_candidatos(tema.id).filter((c) => passa_nos_filtros(c, filtros.data))
    const ranking: DetalheTema['ranking'] = {}
    for (const idioma of IDIOMAS_RADAR.filter((i) => tema.idiomas.includes(i))) {
      ranking[idioma] = candidatos
        .filter((c) => c.idioma === idioma)
        .map((c): CandidatoDetalhado => ({ ...c, variacao: variacao_candidato(c), thumbnails: thumbnails_do(c) }))
    }
    res.json({ tema, buscas: evolucao_buscas(r.listar_buscas(tema.id)), ranking } satisfies DetalheTema)
  })

  // Só `thumbs/<canal>/<arquivo>.jpg` de dentro da pasta do tema; qualquer caminho que saia dela é 404.
  app.get('/api/radar/temas/:id/thumbs/:canal/:arquivo', (req, res) => {
    const tema = exigir_tema(req.params.id)
    const { canal, arquivo } = req.params
    const base = pasta_thumbs(tema.id)
    const caminho = path.resolve(base, canal, arquivo)
    const [pasta, nome, resto] = path.relative(base, caminho).split(path.sep)
    if (pasta !== canal || nome !== arquivo || resto !== undefined || !arquivo.toLowerCase().endsWith('.jpg')) throw nao_encontrado('Thumbnail')
    res.type('image/jpeg').sendFile(caminho, (erro) => {
      if (erro && !res.headersSent) res.status(404).json({ erro: 'Thumbnail não encontrada.', sugestao: 'Peça a triagem do canal de novo.' })
    })
  })

  app.put('/api/radar/candidatos/:id', (req, res) => {
    const candidato = exigir_candidato(req.params.id)
    const dados = esquema_estado_candidato.safeParse(req.body)
    if (!dados.success) {
      throw new ErroOperacional('O estado do candidato é inválido.', 'Use novo, salvo ou descartado; "referencia" só vem do estudo do candidato.', 400)
    }
    if (candidato.estado === 'referencia') {
      throw new ErroOperacional('O candidato já é uma referência estudada.', 'Remova a referência na Biblioteca se não quiser mais estudá-lo.', 400)
    }
    res.json({ candidato: radar().definir_estado_candidato(candidato.id, dados.data.estado) } satisfies RespostaCandidato)
  })

  // Triagem avulsa: sem a busca nos parâmetros, não dispara o parecer.
  app.post('/api/radar/candidatos/:id/avaliar', (req, res) => {
    const { job } = enfileirar_triagem({ banco, executor: ctx.executor, candidato: exigir_candidato(req.params.id) })
    res.status(202).json({ job: { id: job.id, referencia: job.referencia } } satisfies RespostaJobRadar)
  })

  // Cadastra o canal pelo endereço `/channel/<id>` (o id que a API e o yt-dlp dão), com estudo automático.
  app.post('/api/radar/candidatos/:id/estudar', async (req, res) => {
    const candidato = exigir_candidato(req.params.id)
    const tema = exigir_tema(candidato.tema_id)
    const { referencia } = await ctx.cadastro.cadastrar(`https://www.youtube.com/channel/${candidato.canal_yt_id}`, true)
    const canal = tema.canal_id ? ler_canal(banco, tema.canal_id) : null
    if (canal) vincular_referencias(banco, canal.id, [...canal.referencias.map((r) => r.id), referencia.id])
    const corpo: RespostaEstudoCandidato = {
      candidato: radar().vincular_referencia(candidato.id, referencia.id),
      referencia: criar_referencias({ banco }).obter(referencia.id)!,
    }
    res.json(corpo)
  })

  app.post('/api/radar/temas/:id/parecer', (req, res) => {
    const tema = exigir_tema(req.params.id)
    if (!radar().listar_buscas(tema.id).some((b) => b.estado === 'concluida')) {
      throw new ErroOperacional('O tema ainda não tem busca concluída.', 'Busque canais do tema antes de pedir o parecer.', 409)
    }
    // "Refazer" com um parecer já pendente ou em execução devolve esse job.
    const job =
      job_ativo(banco, NOME_JOB_AVALIAR_NICHO, referencia_avaliar_nicho(tema.id), ['pendente', 'executando']) ??
      enfileirar_parecer({ banco, executor: ctx.executor, tema_id: tema.id })
    res.status(202).json({ job: { id: job.id, referencia: job.referencia } } satisfies RespostaJobRadar)
  })

  app.get('/api/radar/comparar', (req, res) => {
    const ids = ids_dos_temas(req.query.temas)
    if (ids.length < MIN_TEMAS_COMPARACAO || ids.length > MAX_TEMAS_COMPARACAO) {
      throw new ErroOperacional(`Escolha de ${MIN_TEMAS_COMPARACAO} a ${MAX_TEMAS_COMPARACAO} temas para comparar.`, 'Marque os temas na lista do Radar e compare de novo.', 400)
    }
    const r = radar()
    const itens = comparar_temas(ids.map((id) => ({ tema_id: exigir_tema(id).id, buscas: r.listar_buscas(id) })))
    res.json({ itens } satisfies RespostaComparacao)
  })
}
