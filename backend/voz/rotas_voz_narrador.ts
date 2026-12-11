// vozes-das-referencias · 4.4 e 4.5 · Voz do narrador pelas referências (design D8; spec voz-narrador-referencias:
// "Perfis disponíveis para a série", "Pedido da voz do narrador" e "Mesma voz em outra série do canal").
// Contrato em `compartilhado/contratos/narrador.ts`. O pedido só enfileira o job `criar_voz_narrador` (interativo);
// a cópia cria outra voz desenhada com a mesma descrição, semente e medidas, sem GPU.
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { obter_projeto } from '../projetos/projetos'
import type {
  PedidoCopiarVozNarrador,
  PedidoVozNarrador,
  RespostaCopiarVozNarrador,
  RespostaNarradoresReferencias,
  RespostaVozNarrador,
  SotaqueNarrador,
} from '../../compartilhado/contratos/narrador'
import { nome_voz_narrador } from './job_criar_voz_narrador'
import { gravar_medidas_voz, ler_medidas_voz } from './medidas_voz'
import { idioma_do_projeto } from './palavras_cena'
import { perfis_da_serie, vozes_do_canal } from './perfil_narrador_serie'
import { ERRO_VOXCPM_AUSENTE, SUGESTAO_VOXCPM_AUSENTE } from './provedor_voxcpm'
import type { VozesLocais } from './vozes_locais'

export interface ContextoRotasVozNarrador {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  /** Repositório de vozes do workspace atual. */
  vozes: () => VozesLocais
  /** VoxCPM2 pronto para sintetizar (sonda do servidor). */
  pronto: () => boolean | Promise<boolean>
}

const GENEROS = ['feminino', 'masculino']
const FAIXAS = ['crianca', 'adulto', 'idoso']
const SOTAQUES_DO_IDIOMA: Record<'pt' | 'en', SotaqueNarrador[]> = { pt: ['brasileiro', 'europeu'], en: ['americano', 'britanico'] }
const PREFIXO_VOZ = 'voxcpm/'

const invalido = (mensagem: string, sugestao: string) => new ErroOperacional(mensagem, sugestao, 400)

function exigir_serie(ctx: ContextoRotasVozNarrador, id: string) {
  const projeto = obter_projeto(ctx.banco, id)
  if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto e tente de novo.', 404)
  return projeto
}

const texto = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function registrar_rotas_voz_narrador(app: Express, ctx: ContextoRotasVozNarrador): void {
  app.get('/api/projetos/:id/narradores-referencias', (req, res) => {
    const projeto = exigir_serie(ctx, req.params.id)
    const corpo: RespostaNarradoresReferencias = {
      idioma: idioma_do_projeto(ctx.banco, projeto.canal_id) === 'en' ? 'en' : 'pt',
      perfis: perfis_da_serie(ctx.banco, projeto.id),
      vozes_do_canal: vozes_do_canal(ctx.banco, projeto.id),
      tem_audio_narrado: Boolean(ctx.banco.prepare("SELECT 1 FROM cenas WHERE projeto_id = ? AND coalesce(voz_audio, '') <> '' LIMIT 1").get(projeto.id)),
    }
    res.json(corpo)
  })

  app.post('/api/projetos/:id/voz-narrador', async (req, res) => {
    const projeto = exigir_serie(ctx, req.params.id)
    const b = (req.body ?? {}) as Partial<Record<keyof PedidoVozNarrador, unknown>>
    const referencia_id = texto(b.referencia_id)
    if (!referencia_id) throw invalido('Escolha a referência do narrador.', 'Informe a referência de onde vem o perfil da voz.')
    const da_referencia = perfis_da_serie(ctx.banco, projeto.id).find((p) => p.referencia_id === referencia_id)
    if (!da_referencia) throw invalido('Essa referência não é desta série ou está sem perfil de narrador.', 'Escolha uma das referências com perfil de narrador.')
    if (b.genero !== undefined && !GENEROS.includes(String(b.genero))) throw invalido('Gênero inválido.', 'Use "feminino" ou "masculino".')
    if (b.faixa_etaria !== undefined && !FAIXAS.includes(String(b.faixa_etaria))) throw invalido('Idade inválida.', 'Use "crianca", "adulto" ou "idoso".')
    const genero = b.genero ?? da_referencia.perfil.genero
    if (!genero) throw invalido('O perfil dessa referência está sem gênero.', 'Escolha o gênero do narrador (feminino ou masculino) e tente de novo.')
    const idioma = idioma_do_projeto(ctx.banco, projeto.canal_id) === 'en' ? 'en' : 'pt'
    if (b.sotaque !== undefined && !SOTAQUES_DO_IDIOMA[idioma].includes(b.sotaque as SotaqueNarrador)) {
      throw invalido('Esse sotaque não é do idioma do canal.', `Escolha um destes: ${SOTAQUES_DO_IDIOMA[idioma].join(', ')}.`)
    }
    const referencia = `voz_narrador:${projeto.id}`
    const ativo = ctx.banco.prepare("SELECT 1 FROM jobs WHERE referencia = ? AND status IN ('pendente', 'executando') LIMIT 1").get(referencia)
    if (ativo) throw new ErroOperacional('Já há uma voz do narrador sendo gerada para esta série.', 'Espere o fim do job na fila ou cancele-o.', 409)
    let pronto = false
    try { pronto = Boolean(await ctx.pronto()) } catch { /* motor ausente */ }
    if (!pronto) throw new ErroOperacional(ERRO_VOXCPM_AUSENTE, SUGESTAO_VOXCPM_AUSENTE, 503)
    const job = ctx.executor.enfileirar({
      nome: 'criar_voz_narrador',
      prioridade: 'interativo',
      projeto_id: projeto.id,
      referencia,
      parametros: {
        projeto_id: projeto.id, referencia_id, genero,
        ...(b.faixa_etaria !== undefined ? { faixa_etaria: b.faixa_etaria } : {}),
        ...(b.sotaque !== undefined ? { sotaque: b.sotaque } : {}),
        workspace: ctx.resolver_workspace(),
      },
    })
    const corpo = { job } as unknown as RespostaVozNarrador
    res.status(202).json(corpo)
  })

  app.post('/api/projetos/:id/voz-narrador/copiar', (req, res) => {
    const projeto = exigir_serie(ctx, req.params.id)
    const b = (req.body ?? {}) as Partial<PedidoCopiarVozNarrador>
    const bruto = texto(b.voz_id)
    const id = bruto.startsWith(PREFIXO_VOZ) ? bruto.slice(PREFIXO_VOZ.length) : bruto
    const origem = id ? vozes_do_canal(ctx.banco, projeto.id).find((v) => v.id === id) : undefined
    if (!origem) {
      throw invalido('Essa voz não é a do narrador de outra série deste canal.', 'Escolha uma voz da lista "Vozes do canal".')
    }
    const vozes = ctx.vozes()
    const voz = vozes.criar_desenhada({
      nome: nome_voz_narrador(vozes, projeto.titulo), genero: origem.genero, faixa_etaria: origem.faixa_etaria,
      descricao: origem.descricao, semente: origem.semente, projeto_id: projeto.id,
      idioma: idioma_do_projeto(ctx.banco, projeto.canal_id) === 'en' ? 'en' : 'pt',
    })
    const medidas = ler_medidas_voz(ctx.banco, origem.id)
    if (medidas) gravar_medidas_voz(ctx.banco, voz.id, medidas)
    ctx.banco.prepare('UPDATE projetos SET voz_narrador = ?, atualizado_em = ? WHERE id = ?').run(voz.voz_id, Date.now(), projeto.id)
    const corpo = { voz } as unknown as RespostaCopiarVozNarrador
    res.status(201).json(corpo)
  })
}
