// vozes-gratis · 2.5 · Rotas de vozes próprias do VoxCPM2 (design D3; spec voz-local-voxcpm:
// "Vozes próprias" e "Autorização e exclusão"). Contrato em `compartilhado/contratos/vozes_locais.ts`.
// O upload da voz clonada chega CRU (o `express.raw` vale só nessa rota, como no documento), com
// os campos na query; o temporário em `<workspace>/.tmp/vozes/` some no sucesso e no erro.
// A prévia de desenho não salva nada e devolve `{ semente, wav_base64, descricao_modelo }`: a descrição
// em português passa pelo Ollama (`modelo` do corpo) antes do VoxCPM2, que só acerta idade e gênero
// em inglês (vozes-padrao 4.10).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { randomInt, randomUUID } from 'node:crypto'
import path from 'node:path'
import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import { ErroOperacional } from '../modulos/erros'
import type { FuncaoChatOllama } from '../modulos/enredo'
import { parece_portugues, traduzir } from '../modulos/ingles'
import type { MotorVoxcpm } from '../modulos/motor_voxcpm'
import type { ExecutarFfmpeg } from '../modulos/executar_ffmpeg'
import {
  args_normalizar_voxcpm,
  ERRO_SEM_FFMPEG,
  ERRO_VOXCPM_AUSENTE,
  SUGESTAO_SEM_FFMPEG,
  SUGESTAO_VOXCPM_AUSENTE,
} from '../modulos/provedor_voxcpm'
import type { FaixaEtariaVoz, GeneroVoz, VozesLocais } from '../modulos/vozes_locais'
import type {
  RespostaListaVozesLocais,
  RespostaPreviaVozLocal,
  RespostaVozLocal,
  RespostaVozesPadrao,
} from '../../compartilhado/contratos/vozes_locais'

export interface ContextoRotasVozesLocais {
  // Repositório do workspace ATUAL (o workspace pode mudar em tempo de execução).
  vozes: () => VozesLocais
  motor: Pick<MotorVoxcpm, 'sintetizar'>
  pronto: () => boolean | Promise<boolean>
  // GPU da síntese de voz (agendador: `escolher_gpu('sintetizar_voz', gpus)`).
  gpu_voz: () => string
  resolver_workspace: () => string
  // vozes-padrao · 4.9 · ffmpeg do app: a prévia é normalizada como as cenas (loudnorm, 24 kHz).
  ffmpeg: ExecutarFfmpeg | null
  // vozes-padrao · 4.10 · Chat do Ollama que traduz a descrição da prévia para o inglês.
  chat: FuncaoChatOllama
}

const LIMITE_UPLOAD = '50mb'

// vozes-padrao · 4.10 · Descrições de voz são curtas e quase sem acento ("voz grave de um senhor idoso"):
// além do detector geral (`parece_portugues`, que pede 2 sinais), palavras típicas de voz em português.
const PALAVRAS_VOZ_PT =
  /(?<![\p{L}\p{N}])(?:voz|homem|mulher|menin[oa]|garot[oa]|rapaz|moça|senhora?|jovem|idos[oa]|velh[oa]|feminin[oa]|masculin[oa]|grossa|rouca|calm[oa]|animad[oa]|sotaque|narrador[a]?)(?![\p{L}\p{N}])/iu

function descricao_em_portugues(descricao: string): boolean {
  return parece_portugues(descricao) || PALAVRAS_VOZ_PT.test(descricao)
}
const FRASE_PREVIA = 'Olá! Esta é a minha voz para contar a história.'
const TEXTO_PREVIA_MAX = 300
const SEMENTE_MAX = 2 ** 31 - 1

const invalido = (mensagem: string, sugestao: string) => new ErroOperacional(mensagem, sugestao, 400)

function traduzir_corpo_grande(erro: unknown, _req: Request, _res: Response, next: NextFunction): void {
  if ((erro as { type?: string } | null)?.type === 'entity.too.large') {
    next(new ErroOperacional('O áudio de referência passa de 50 MB.', 'Envie um trecho de 5 a 30 segundos.', 413))
    return
  }
  next(erro)
}

const texto_query = (req: Request, campo: string): string | undefined => {
  const v = req.query[campo]
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined
}

async function motor_pronto(ctx: ContextoRotasVozesLocais): Promise<boolean> {
  try { return Boolean(await ctx.pronto()) } catch { return false }
}

export function registrar_rotas_vozes_locais(app: Express, ctx: ContextoRotasVozesLocais): void {
  app.get('/api/vozes-locais', (_req, res) => {
    const corpo: RespostaListaVozesLocais = { vozes: ctx.vozes().listar() }
    res.json(corpo)
  })

  // vozes-padrao · 1.3 · estado das vozes padrão, restauração e aviso único.
  app.get('/api/vozes-locais/padrao', (_req, res) => {
    const vozes = ctx.vozes()
    const corpo: RespostaVozesPadrao = { faltam: vozes.faltam_padrao(), aviso: vozes.aviso_padrao() }
    res.json(corpo)
  })

  app.post('/api/vozes-locais/padrao/restaurar', (_req, res) => {
    const corpo: RespostaListaVozesLocais = { vozes: ctx.vozes().restaurar_padrao() }
    res.json(corpo)
  })

  app.put('/api/vozes-locais/padrao/aviso', (_req, res) => {
    ctx.vozes().marcar_aviso_padrao_visto()
    res.status(204).end()
  })

  app.post('/api/vozes-locais/desenhada', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>
    const voz = ctx.vozes().criar_desenhada({
      nome: String(b.nome ?? ''),
      descricao: String(b.descricao ?? ''),
      semente: b.semente as number,
      genero: (b.genero ?? null) as GeneroVoz | null,
      faixa_etaria: (b.faixa_etaria ?? null) as FaixaEtariaVoz | null,
    })
    const corpo: RespostaVozLocal = { voz }
    res.status(201).json(corpo)
  })

  const corpo_cru = express.raw({ type: () => true, limit: LIMITE_UPLOAD })
  app.post('/api/vozes-locais/clonada', corpo_cru, traduzir_corpo_grande, async (req: Request, res: Response) => {
    const audio = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
    if (audio.length === 0) {
      throw invalido('Envie o áudio de referência.', 'Escolha um arquivo de áudio de 5 a 30 segundos.')
    }
    const ext_bruta = texto_query(req, 'extensao')?.replace(/^\./, '') ?? ''
    const extensao = /^[a-z0-9]{1,8}$/i.test(ext_bruta) ? ext_bruta.toLowerCase() : 'bin'
    const pasta = path.join(ctx.resolver_workspace(), '.tmp', 'vozes')
    mkdirSync(pasta, { recursive: true })
    const temporario = path.join(pasta, `upload_${randomUUID()}.${extensao}`)
    try {
      writeFileSync(temporario, audio)
      const voz = await ctx.vozes().clonar({
        nome: texto_query(req, 'nome') ?? '',
        arquivo_origem: temporario,
        transcricao: texto_query(req, 'transcricao') ?? null,
        autorizacao: texto_query(req, 'autorizacao') === 'true',
        genero: (texto_query(req, 'genero') ?? null) as GeneroVoz | null,
        faixa_etaria: (texto_query(req, 'faixa_etaria') ?? null) as FaixaEtariaVoz | null,
      })
      const corpo: RespostaVozLocal = { voz }
      res.status(201).json(corpo)
    } finally {
      rmSync(temporario, { force: true })
    }
  })

  // Prévia de desenho sem salvar: `{ descricao, texto?, semente?, modelo? }` → `{ semente, wav_base64, descricao_modelo }`.
  app.post('/api/vozes-locais/previa', async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>
    const descricao = typeof b.descricao === 'string' ? b.descricao.trim() : ''
    if (!descricao) throw invalido('Descreva a voz desenhada.', 'Escreva como a voz soa (timbre, ritmo, idade).')
    if (b.texto !== undefined && b.texto !== null && typeof b.texto !== 'string') {
      throw invalido('O texto da prévia deve ser uma string.', 'Envie até 300 caracteres ou omita "texto" para ouvir a frase padrão.')
    }
    const texto = typeof b.texto === 'string' ? b.texto.trim() : FRASE_PREVIA
    if (texto.length < 1 || texto.length > TEXTO_PREVIA_MAX) {
      throw invalido(
        `O texto da prévia deve ter de 1 a ${TEXTO_PREVIA_MAX} caracteres.`,
        'Encurte a frase ou omita "texto" para ouvir a frase padrão.',
      )
    }
    let semente: number
    if (b.semente === undefined || b.semente === null) semente = randomInt(0, SEMENTE_MAX)
    else if (typeof b.semente === 'number' && Number.isSafeInteger(b.semente) && b.semente >= 0) semente = b.semente
    else throw invalido('Semente inválida.', 'A semente é um número inteiro, zero ou positivo.')
    const modelo = typeof b.modelo === 'string' ? b.modelo.trim() : ''
    const em_portugues = descricao_em_portugues(descricao)
    if (!modelo && em_portugues) {
      throw invalido(
        'Sem modelo do Ollama para traduzir a descrição da voz.',
        'Escreva a descrição em inglês ou escolha o modelo do Ollama nas configurações do projeto.',
      )
    }

    if (!(await motor_pronto(ctx))) throw new ErroOperacional(ERRO_VOXCPM_AUSENTE, SUGESTAO_VOXCPM_AUSENTE, 503)
    const ffmpeg = ctx.ffmpeg
    if (!ffmpeg) throw new ErroOperacional(ERRO_SEM_FFMPEG, SUGESTAO_SEM_FFMPEG, 409)

    const pasta = path.join(ctx.resolver_workspace(), '.tmp', 'previas')
    mkdirSync(pasta, { recursive: true })
    const base = path.join(pasta, `previa_voxcpm_${randomUUID()}`)
    const bruto = `${base}.bruto.wav`
    const saida = `${base}.wav`
    const aborto = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) aborto.abort()
      rmSync(bruto, { force: true })
      rmSync(saida, { force: true })
    })
    try {
      const descricao_modelo = em_portugues ? await traduzir(ctx.chat, modelo, descricao, 'pt_en', [], aborto.signal) : descricao
      if (aborto.signal.aborted) return
      await ctx.motor.sintetizar({ texto, descricao: descricao_modelo, semente, saida: bruto }, ctx.gpu_voz(), aborto.signal)
      if (aborto.signal.aborted) return
      // Mesmos argumentos das cenas: volume igualado (loudnorm) e WAV mono 16 bits de 24 kHz.
      await ffmpeg(args_normalizar_voxcpm(bruto, saida), { signal: aborto.signal })
      if (aborto.signal.aborted) return
      const corpo: RespostaPreviaVozLocal = { semente, wav_base64: readFileSync(saida).toString('base64'), descricao_modelo }
      res.json(corpo)
    } catch (e: unknown) {
      if (aborto.signal.aborted) return
      if (e instanceof ErroOperacional) throw e
      const msg = e instanceof Error && e.message ? e.message : 'Falha ao gerar a prévia com o VoxCPM2.'
      throw new ErroOperacional(msg, 'Confira o VoxCPM2 no painel Ferramentas e tente de novo.', 422)
    } finally {
      rmSync(bruto, { force: true })
      rmSync(saida, { force: true })
    }
  })

  // renomear-voz · 1.2 · Só `nome` do corpo vale; os demais campos são ignorados.
  app.patch('/api/vozes-locais/:id', (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>
    const corpo: RespostaVozLocal = { voz: ctx.vozes().renomear(req.params.id, String(b.nome ?? '')) }
    res.json(corpo)
  })

  app.delete('/api/vozes-locais/:id', (req, res) => {
    ctx.vozes().excluir(req.params.id)
    res.status(204).end()
  })
}
