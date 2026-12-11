// executor-jobs · D-8 · Rotas de voz (spec voz-tts, fila-jobs): validam de forma síncrona
// (404/400/422) e só enfileiram `sintetizar_voz` por cena, respondendo 202
// `{ jobs: [{ id, referencia }] }`. A falha do motor aparece no job (status "erro"), não na
// resposta. Tudo (batch) e cena avulsa (interativo) usam a referência `voz:<id>:cena_<ordem>`.
import type { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { Express } from 'express'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { PrioridadeJob } from '../fila/fila_jobs'
import { esquema_pedido_voz } from '../../compartilhado/contratos/voz'
import { listar_cenas } from '../roteiro/enredo'
import { enfileirar_voz_cena } from '../midia/enfileirar_midia'
import { audio_exigido } from '../montagem/montagem'
import { obter_projeto } from '../projetos/projetos'
import { estado_voz_cenas } from '../projetos/servico_estado_projeto'
import { provedor_voxcpm_atual, sintetizar, type FuncaoSintetizar } from './servico_tts'
import type { ProvedorVoxcpm } from './provedor_voxcpm'
import { catalogo_vozes } from './provedores_voz'
import { separar_provedor } from './voz'
import { frase_previa } from '../../compartilhado/contratos/vozes_padrao'
import { ErroOperacional } from '../nucleo/erros'
import { pasta_cena } from '../nucleo/caminhos'

export interface ContextoRotasVoz {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  // Síntese da prévia injetável (testes trocam o VoxCPM2 por um falso); ausente, o VoxCPM2.
  sintetizar_previa?: FuncaoSintetizar
  // vozes-gratis · 2.4 · Provedor VoxCPM2 do catálogo; ausente, o ligado em `servico_tts`
  // (`definir_provedor_voxcpm`). Nenhum dos dois = o VoxCPM2 não entra no catálogo.
  voxcpm?: ProvedorVoxcpm
  // vozes-gratis · 2.5 · GPU da prévia `voxcpm/` (agendador: `escolher_gpu('sintetizar_voz', gpus)`);
  // ausente, a padrão de `servico_tts`.
  gpu_voz?: () => string
}

const TEXTO_PREVIA_MAX = 300

export function registrar_rotas_voz(app: Express, ctx: ContextoRotasVoz): void {
  const { banco, executor, resolver_workspace } = ctx

  function enfileirar_cena(projeto_id: string, ordem: number, prioridade: PrioridadeJob, workspace: string) {
    return enfileirar_voz_cena(banco, executor, projeto_id, ordem, prioridade, workspace)
  }

  // Listagem do painel (vozes-padrao · 3.4): catálogo `{ vozes, avisos }` só do VoxCPM2.
  // Motor não pronto, não ligado ou sem vozes vira aviso; a resposta é sempre 200, nunca 500.
  app.get('/api/vozes', async (_req, res) => {
    const voxcpm = ctx.voxcpm ?? provedor_voxcpm_atual()
    const provedores = voxcpm ? [await voxcpm.catalogo()] : []
    const { vozes, avisos } = await catalogo_vozes(provedores)
    res.json({ vozes, avisos })
  })

  // Prévia de voz (voz-provedores · 1.6, design D4): `{ voz, texto? }` com texto de 1 a
  // 300 caracteres (frase fixa quando ausente). Cada pedido grava um WAV ÚNICO em
  // `<workspace>/.tmp/previas/` e o apaga ao fechar a resposta — inclusive em 422 e abort.
  app.post('/api/vozes/previa', async (req, res) => {
    const corpo = req.body as { voz?: unknown; texto?: unknown } | undefined
    const voz = corpo?.voz
    if (typeof voz !== 'string' || voz.trim() === '') {
      res.status(400).json({ erro: 'Informe a voz para a prévia.', sugestao: 'Envie { "voz": "<id da voz>" } no corpo.' })
      return
    }
    const texto_bruto = corpo?.texto
    if (texto_bruto !== undefined && texto_bruto !== null && typeof texto_bruto !== 'string') {
      res.status(400).json({ erro: 'O texto da prévia deve ser uma string.', sugestao: 'Envie até 300 caracteres ou omita "texto" para ouvir a frase padrão.' })
      return
    }
    const texto = typeof texto_bruto === 'string' ? texto_bruto.trim() : frase_previa(idioma_da_voz(banco, voz.trim()))
    if (texto.length < 1 || texto.length > TEXTO_PREVIA_MAX) {
      res.status(400).json({
        erro: `O texto da prévia deve ter de 1 a ${TEXTO_PREVIA_MAX} caracteres.`,
        sugestao: 'Encurte a frase ou omita "texto" para ouvir a frase padrão.',
      })
      return
    }
    const pasta = path.join(resolver_workspace(), '.tmp', 'previas')
    mkdirSync(pasta, { recursive: true })
    const nome = `previa_${randomUUID()}.wav`
    const saida = path.join(pasta, nome)
    const aborto = new AbortController()
    // `close` cobre sucesso, 422 e cliente que cai no meio; a segunda remoção abaixo cobre
    // a síntese que termina depois do aborto e grava o arquivo já apagado.
    res.on('close', () => {
      if (!res.writableEnded) aborto.abort()
      rmSync(saida, { force: true })
    })
    // VoxCPM2: o provedor desta instância (quando ligado), na GPU escolhida para voz.
    const gpu = ctx.gpu_voz?.()
    const voz_id = voz.trim()
    let id_nativo: string
    try { id_nativo = separar_provedor(voz_id).id }
    catch (e: unknown) {
      const erro = e instanceof ErroOperacional ? e : null
      res.status(422).json({ erro: erro?.mensagem ?? 'Voz inválida.', sugestao: erro?.sugestao ?? 'Escolha uma voz do VoxCPM2.' })
      return
    }
    const pedido = { texto, voz: voz_id, saida, ...(gpu ? { gpu } : {}) }
    const r = ctx.sintetizar_previa
      ? await ctx.sintetizar_previa(pedido, aborto.signal)
      : ctx.voxcpm
        ? await ctx.voxcpm.sintetizar({ texto, id: id_nativo, saida }, gpu ?? '0', aborto.signal)
        : await sintetizar(pedido, aborto.signal)
    if (aborto.signal.aborted) {
      rmSync(saida, { force: true })
      return
    }
    if (!r.ok) {
      res.status(422).json({ erro: r.erro ?? 'Falha ao sintetizar a prévia.', sugestao: r.sugestao ?? 'Tente de novo.' })
      return
    }
    res.type('audio/wav').sendFile(nome, { root: pasta, dotfiles: 'allow' })
  })

  // "Sintetizar tudo" (spec voz-tts — 'Todas as cenas enfileiradas'): um job batch por cena;
  // sem enredo (0 cenas) → 422 orientando gerar o enredo.
  app.post('/api/voz/:id', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const cenas = listar_cenas(banco, projeto.id)
    if (cenas.length === 0) {
      res.status(422).json({
        erro: 'Este projeto ainda não tem enredo (nenhuma cena para sintetizar).',
        sugestao: 'Gere o enredo do projeto primeiro e tente de novo.',
      })
      return
    }
    // Corpo opcional `{ cenas?: number[] }` (D3): sem corpo, todas as cenas.
    const pedido = esquema_pedido_voz.safeParse(req.body ?? {})
    if (!pedido.success) {
      res.status(400).json({
        erro: 'Pedido inválido: "cenas" deve ser uma lista de inteiros a partir de 1.',
        sugestao: 'Envie {"cenas":[1,2]} ou omita o corpo para sintetizar todas.',
      })
      return
    }
    const pedidas = pedido.data.cenas
    if (pedidas) {
      const existentes = new Set(cenas.map((c) => c.ordem))
      const ausente = pedidas.find((n) => !existentes.has(n))
      if (ausente !== undefined) {
        res.status(400).json({
          erro: `Cena ${ausente} não existe neste projeto. Use uma ordem entre 1 e ${projeto.num_cenas}.`,
        })
        return
      }
    }
    // Cena sem fala sai em silêncio (spec voz-tts — 'Cena sem fala'): pedida explicitamente
    // → 400 (a lista inteira é recusada, sem job); sem corpo, só as cenas com fala entram.
    if (pedidas) {
      const muda = cenas.find((c) => pedidas.includes(c.ordem) && !audio_exigido(c))
      if (muda) {
        res.status(400).json({ erro: `A cena ${muda.ordem} não tem fala para sintetizar.` })
        return
      }
    }
    const alvo = (pedidas ? cenas.filter((c) => pedidas.includes(c.ordem)) : cenas).filter(audio_exigido)
    const workspace = resolver_workspace()
    res.status(202).json({ jobs: alvo.map((c) => enfileirar_cena(projeto.id, c.ordem, 'batch', workspace)) })
  })

  // Síntese de UMA cena (spec voz-tts — 'Síntese de voz por cena'), interativa: 400 pt-BR em
  // ordem inválida ou sem cena nesse número.
  app.post('/api/voz/:id/cena/:ordem', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const ordem = Number(req.params.ordem)
    if (!Number.isInteger(ordem) || ordem < 1) {
      res.status(400).json({ erro: 'Cena inválida: informe a ordem da cena (inteiro a partir de 1).' })
      return
    }
    if (!listar_cenas(banco, projeto.id).some((c) => c.ordem === ordem)) {
      res.status(400).json({
        erro: `Cena ${ordem} não existe neste projeto. Gere o enredo ou use uma ordem entre 1 e ${projeto.num_cenas}.`,
      })
      return
    }
    res.status(202).json({ jobs: [enfileirar_cena(projeto.id, ordem, 'interativo', resolver_workspace())] })
  })

  // narracao-primeiro · 3.4 · Transcrição das falas já sintetizadas: um job `transcrever_palavras`
  // (CPU) por cena com fala, com áudio e sem palavras (ou com palavras de outra assinatura de voz).
  app.post('/api/voz/:id/palavras', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const workspace = resolver_workspace()
    const gravadas = new Map(
      (banco.prepare('SELECT ordem, assinatura_voz, voz_palavras, voz_palavras_assinatura FROM cenas WHERE projeto_id = ?')
        .all(projeto.id) as { ordem: number; assinatura_voz: string | null; voz_palavras: string | null; voz_palavras_assinatura: string | null }[])
        .map((l) => [l.ordem, l]),
    )
    const pendentes = listar_cenas(banco, projeto.id).filter((c) => {
      if (!audio_exigido(c)) return false
      if (!existsSync(path.join(pasta_cena(workspace, projeto.alias, c.ordem), 'audio.wav'))) return false
      const l = gravadas.get(c.ordem)
      return !l?.voz_palavras || l.voz_palavras_assinatura !== l.assinatura_voz
    })
    const jobs = pendentes.map((c) => {
      const referencia = `palavras:${projeto.id}:cena_${c.ordem}`
      const job = executor.enfileirar({
        nome: 'transcrever_palavras', prioridade: 'batch', projeto_id: projeto.id, referencia,
        parametros: { projeto_id: projeto.id, ordem: c.ordem, workspace },
      })
      return { id: job.id, referencia }
    })
    res.status(202).json({ jobs })
  })

  // Estado de síntese por cena (spec voz-tts): status do ÚLTIMO job `sintetizar_voz` da cena
  // (null = nunca sintetizada) + audio.wav presente.
  app.get('/api/voz/:id/estado', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    res.json({ alias: projeto.alias, cenas: estado_voz_cenas(banco, projeto, resolver_workspace()) })
  })
}

// Idioma da voz local pelo id qualificado (`voxcpm/<id>`); voz desconhecida ou do usuário fica sem idioma.
function idioma_da_voz(banco: DatabaseSync, voz: string): 'pt' | 'en' | null {
  const id = voz.includes('/') ? voz.slice(voz.indexOf('/') + 1) : voz
  const linha = banco.prepare('SELECT idioma FROM vozes_locais WHERE id = ?').get(id) as { idioma: string | null } | undefined
  return linha?.idioma === 'en' || linha?.idioma === 'pt' ? linha.idioma : null
}
