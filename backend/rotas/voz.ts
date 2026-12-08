// executor-jobs · D-8 · Rotas de voz (spec voz-tts, fila-jobs): validam de forma síncrona
// (404/400/422) e só enfileiram `sintetizar_voz` por cena, respondendo 202
// `{ jobs: [{ id, referencia }] }`. A falha do motor aparece no job (status "erro"), não na
// resposta. Tudo (batch) e cena avulsa (interativo) usam a referência `voz:<id>:cena_<ordem>`.
import type { DatabaseSync } from 'node:sqlite'
import { mkdirSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { Express } from 'express'
import type { Config } from '../config'
import type { ExecutorJobs } from '../modulos/executor_jobs'
import type { PrioridadeJob } from '../modulos/fila_jobs'
import { esquema_pedido_voz } from '../../compartilhado/contratos/voz'
import { listar_cenas } from '../modulos/enredo'
import { enfileirar_voz_cena } from '../modulos/enfileirar_midia'
import { audio_exigido } from '../modulos/montagem'
import { obter_projeto } from '../modulos/projetos'
import { estado_voz_cenas } from '../modulos/servico_estado_projeto'
import { pesos_padrao, provedor_kokoro, provedor_voxcpm_atual, sintetizar, tts_real, type FuncaoListarVozes, type FuncaoSintetizar } from '../modulos/servico_tts'
import type { ProvedorVoxcpm } from '../modulos/provedor_voxcpm'
import { PREFIXO_VOXCPM } from '../modulos/vozes_locais'
import { catalogo_vozes } from '../modulos/provedores_voz'
import { provedor_eleven, type ClienteHttp } from '../modulos/elevenlabs'
import { calcular_custo_voz, mes_atual, mes_valido, MODELO_POR_PROVEDOR, registrar_consumo_previa, trava_custo_voz } from '../modulos/consumo_voz'
import { separar_provedor } from '../modulos/voz'
import type { ExecutarFfmpeg } from '../modulos/executar_ffmpeg'
import type { ConfigEleven } from '../modulos/provedores'

export interface ContextoRotasVoz {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  listar_vozes?: FuncaoListarVozes
  sintetizar_previa?: FuncaoSintetizar
  // voz-provedores · 1.8 · Cota, preço e câmbio injetados pelo servidor (testes usam
  // `deps.config`); ausente, `calcular_custo_voz` lê o padrão do ambiente.
  config?: Pick<Config, 'elevenlabs_cota_creditos_mensal' | 'elevenlabs_preco_credito_usd' | 'elevenlabs_cambio_brl'>
    & Partial<Pick<Config, 'elevenlabs_api_key'>>
  // configuracao-provedores · 1.4 · D4 · Origem única (banco → ambiente → padrão), lida a cada
  // requisição; quando presente, vence `config`.
  config_eleven?: () => Promise<ConfigEleven>
  // voz-provedores · D2 · Cliente HTTP do ElevenLabs injetável (testes não vão à rede).
  cliente_eleven?: ClienteHttp
  // ffmpeg da prévia (normaliza o ElevenLabs); ausente, o padrão do app. Testes injetam um falso.
  ffmpeg_previa?: ExecutarFfmpeg
  // vozes-gratis · 2.4 · Provedor VoxCPM2 do catálogo; ausente, o ligado em `servico_tts`
  // (`definir_provedor_voxcpm`). Nenhum dos dois = o VoxCPM2 não entra no catálogo.
  voxcpm?: ProvedorVoxcpm
  // vozes-gratis · 2.5 · GPU da prévia `voxcpm/` (agendador: `escolher_gpu('sintetizar_voz', gpus)`);
  // ausente, a padrão de `servico_tts`.
  gpu_voz?: () => string
}

const FRASE_PREVIA = 'Olá! Esta é a minha voz para contar a história.'
const TEXTO_PREVIA_MAX = 300

export function registrar_rotas_voz(app: Express, ctx: ContextoRotasVoz): void {
  const { banco, executor, resolver_workspace } = ctx
  // Configuração do ElevenLabs desta requisição: origem única se houver, senão `config`.
  const config_atual = async () => (ctx.config_eleven ? await ctx.config_eleven() : ctx.config)

  function enfileirar_cena(projeto_id: string, ordem: number, prioridade: PrioridadeJob, workspace: string) {
    return enfileirar_voz_cena(executor, projeto_id, ordem, prioridade, workspace)
  }

  // Listagem do painel (voz-provedores · D2): catálogo unificado `{ vozes, avisos }`.
  // Provedor ausente ou sem vozes vira aviso; a resposta é sempre 200, nunca 500.
  app.get('/api/vozes', async (_req, res) => {
    // Sem chave, o ElevenLabs fica indisponível e vira aviso; a chave nunca sai na resposta (D8).
    const chave = (await config_atual())?.elevenlabs_api_key ?? null
    // VoxCPM2 sem o motor pronto fica de fora com aviso, como o ElevenLabs sem chave.
    const voxcpm = ctx.voxcpm ?? provedor_voxcpm_atual()
    const provedores = [provedor_kokoro(ctx.listar_vozes), provedor_eleven(chave, ctx.cliente_eleven)]
    if (voxcpm) provedores.push(await voxcpm.catalogo())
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
    const texto = typeof texto_bruto === 'string' ? texto_bruto.trim() : FRASE_PREVIA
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
    const sintetizar_previa = ctx.sintetizar_previa ?? tts_real
    // `sintetizar` roteia pelo provedor do id e converte exceção do TTS em ok: false.
    // Com origem única, a prévia usa a chave dela e o cliente injetado; sem ela, o padrão de `sintetizar`.
    const eleven = ctx.config_eleven
      ? { chave: (await ctx.config_eleven()).elevenlabs_api_key, cliente: ctx.cliente_eleven }
      : undefined
    // VoxCPM2: o provedor desta instância (quando ligado), na GPU escolhida para voz.
    const gpu = ctx.gpu_voz?.()
    const voz_id = voz.trim()
    const r = voz_id.startsWith(PREFIXO_VOXCPM) && ctx.voxcpm
      ? await ctx.voxcpm.sintetizar({ texto, id: voz_id.slice(PREFIXO_VOXCPM.length), saida }, gpu ?? '0', aborto.signal)
      : await sintetizar({ texto, voz: voz_id, saida, pesos: pesos_padrao(), ...(gpu ? { gpu } : {}) }, sintetizar_previa, aborto.signal, ctx.ffmpeg_previa, eleven)
    if (aborto.signal.aborted) {
      rmSync(saida, { force: true })
      return
    }
    if (!r.ok) {
      res.status(422).json({ erro: r.erro ?? 'Falha ao sintetizar a prévia.', sugestao: r.sugestao ?? 'Tente de novo.' })
      return
    }
    // Prévia paga entra no consumo (a cota do ElevenLabs é da conta); Kokoro é grátis e não grava.
    const { provedor } = separar_provedor(voz.trim())
    if (provedor === 'eleven') {
      registrar_consumo_previa(banco, { provedor, modelo: MODELO_POR_PROVEDOR[provedor], caracteres: texto.length, creditos: texto.length })
    }
    res.type('audio/wav').sendFile(nome, { root: pasta, dotfiles: 'allow' })
  })

  // "Sintetizar tudo" (spec voz-tts — 'Todas as cenas enfileiradas'): um job batch por cena;
  // sem enredo (0 cenas) → 422 orientando gerar o enredo.
  app.post('/api/voz/:id', async (req, res) => {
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
    // voz-provedores · 2.5 · D6: cena com voz ElevenLabs (qualquer provedor_elenco) exige
    // `confirmar_custo: true`; sem isso, 422 com o resumo de custo e nenhum job.
    const trava = trava_custo_voz(banco, projeto, alvo, pedido.data.confirmar_custo, await config_atual())
    if (trava) {
      res.status(422).json(trava)
      return
    }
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

  // Custo da voz do projeto (voz-provedores · 1.8, design D6): previsto do roteiro atual +
  // realizado no mês + cota restante. Sem `mes`, vale o mês local atual.
  app.get('/api/projetos/:id/voz/custo', async (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const bruto = req.query.mes
    const mes = bruto === undefined ? mes_atual() : typeof bruto === 'string' ? bruto.trim() : ''
    if (!mes_valido(mes)) {
      res.status(400).json({
        erro: 'Mês inválido: use o formato YYYY-MM.',
        sugestao: 'Informe o mês como YYYY-MM (por exemplo, 2026-12).',
      })
      return
    }
    res.json(calcular_custo_voz(banco, projeto, { mes, config: await config_atual() }))
  })
}
