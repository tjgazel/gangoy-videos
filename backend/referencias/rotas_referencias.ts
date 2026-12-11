// estudar-referencias · 3.3 · Rotas das referências (spec estudo-referencias: "Cadastro da referência",
// "Seleção dos vídeos do canal", "Estudo de um vídeo", "Ferramenta de download" e "Tela Referências").
// Contrato em `compartilhado/contratos/referencias.ts`. Design D2 (listagem), D8 (dados e quadros) e
// D10 (arquivo local: corpo cru de até 4 GB, transmitido em stream para `tmp/`, sem buffer na memória).
// O cadastro por link e o enfileiramento do estudo ficam em `cadastro_referencia.ts`.
import { createWriteStream, existsSync, mkdirSync, rmSync } from 'node:fs'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express, Request, Response } from 'express'
import { ErroOperacional } from '../nucleo/erros'
import type { FuncaoSondar } from '../nucleo/executar_ffmpeg'
import type { CadastroReferencia } from './cadastro_referencia'
import { criar_referencias, type Referencias } from './referencias'
import type { PedidoReferencia, RespostaListaReferencias, RespostaReferencia } from '../../compartilhado/contratos/referencias'

export const LIMITE_ARQUIVO = 4 * 1024 ** 3 // 4 GB
export const EXTENSOES_VIDEO = ['.mp4', '.mkv', '.webm', '.mov']
const RE_QUADRO = /^quadro_\d{3}\.jpg$/

export interface ContextoRotasReferencias {
  banco: DatabaseSync
  resolver_workspace: () => string
  cadastro: Pick<CadastroReferencia, 'cadastrar' | 'estudar'>
  // Duração do arquivo local (ffprobe); sem ela (ou se falhar), 0.
  sondar_duracao?: FuncaoSondar | null
  limite_arquivo?: number // padrão: 4 GB
}

const nao_encontrada = () => new ErroOperacional('Referência não encontrada.', 'Atualize a lista de referências.', 404)

// Segmento de caminho seguro: sem barras, sem `..`, sem caracteres de controle.
const segmento_seguro = (s: string): boolean =>
  s.length > 0 && s !== '.' && s !== '..' && !/[\\/\u0000-\u001f]/.test(s) && !s.includes('..')

export function registrar_rotas_referencias(app: Express, ctx: ContextoRotasReferencias): void {
  const refs = (): Referencias => criar_referencias({ banco: ctx.banco })
  const pasta_ref = (id: string): string => path.join(ctx.resolver_workspace(), 'referencias', id)
  const exigir = (id: string) => refs().obter(id) ?? (() => { throw nao_encontrada() })()

  app.get('/api/referencias', (_req, res) => {
    const corpo: RespostaListaReferencias = { referencias: refs().listar() }
    res.json(corpo)
  })

  app.get('/api/referencias/:id', (req, res) => {
    const corpo: RespostaReferencia = { referencia: exigir(req.params.id) }
    res.json(corpo)
  })

  app.post('/api/referencias', async (req, res) => {
    const pedido = (req.body ?? {}) as Partial<PedidoReferencia>
    const { referencia, criada } = await ctx.cadastro.cadastrar(typeof pedido.url === 'string' ? pedido.url : '', pedido.estudar === true)
    const corpo: RespostaReferencia = { referencia }
    res.status(criada ? 201 : 200).json(corpo)
  })

  // Arquivo local: corpo cru transmitido em stream para `<ws>/referencias/<id>/tmp/<video>/<nome>`.
  // O limite vale pelo Content-Length (antes de ler) e pela contagem dos bytes recebidos.
  app.post('/api/referencias/arquivo', async (req: Request, res: Response) => {
    const limite = ctx.limite_arquivo ?? LIMITE_ARQUIVO
    const nome = typeof req.query.nome === 'string' ? req.query.nome.trim() : ''
    const ext = path.extname(nome).toLowerCase()
    if (!nome || !segmento_seguro(nome) || !EXTENSOES_VIDEO.includes(ext)) {
      req.resume()
      throw new ErroOperacional('Envie um vídeo .mp4, .mkv, .webm ou .mov.', 'Escolha outro arquivo de vídeo.', 400)
    }
    const erro_grande = () => new ErroOperacional('O vídeo passa de 4 GB.', 'Envie um vídeo menor ou corte o trecho que quer estudar.', 413)
    const declarado = Number(req.headers['content-length'])
    if (Number.isFinite(declarado) && declarado > limite) {
      res.set('Connection', 'close')
      throw erro_grande()
    }
    const video_id = nome.replace(/[^\p{L}\p{N}._ -]/gu, '_')
    const r = refs()
    const ref = r.criar({ tipo: 'arquivo', url: null, nome })
    const pasta = path.join(pasta_ref(ref.id), 'tmp', video_id)
    const destino = path.join(pasta, nome)
    let recebidos = 0
    let excedeu = false
    // Conta os bytes; passou do limite, descarta o resto (o corpo é drenado e a resposta sai inteira).
    const contador = new Transform({
      transform(pedaco: Buffer, _enc, feito) {
        recebidos += pedaco.length
        if (recebidos > limite) excedeu = true
        feito(null, excedeu ? undefined : pedaco)
      },
    })
    try {
      mkdirSync(pasta, { recursive: true })
      await pipeline(req, contador, createWriteStream(destino))
      if (excedeu) throw erro_grande()
      if (recebidos === 0) throw new ErroOperacional('O arquivo de vídeo veio vazio.', 'Escolha o arquivo de novo.', 400)
    } catch (e: unknown) {
      r.excluir(ref.id)
      rmSync(pasta_ref(ref.id), { recursive: true, force: true })
      if (e instanceof ErroOperacional) throw e
      throw new ErroOperacional('O envio do vídeo foi interrompido.', 'Envie o arquivo de novo.', 400)
    }
    let duracao = 0
    try { duracao = Math.max(0, Math.round((await ctx.sondar_duracao?.(destino)) ?? 0)) } catch { duracao = 0 }
    const pronta = r.gravar_videos(ref.id, [{ id: video_id, titulo: nome, duracao_s: duracao, views: null, publicado_em: null }])
    const corpo: RespostaReferencia = { referencia: pronta }
    res.status(201).json(corpo)
  })

  app.put('/api/referencias/:id/selecao', (req, res) => {
    exigir(req.params.id)
    const ids = Array.isArray(req.body?.video_ids) ? (req.body.video_ids as unknown[]).map(String) : []
    const corpo: RespostaReferencia = { referencia: refs().definir_selecao(req.params.id, ids) }
    res.json(corpo)
  })

  app.post('/api/referencias/:id/estudar', async (req, res) => {
    res.json({ jobs: await ctx.cadastro.estudar(exigir(req.params.id), req.body?.refazer === true) })
  })

  app.delete('/api/referencias/:id', (req, res) => {
    exigir(req.params.id)
    refs().excluir(req.params.id)
    rmSync(pasta_ref(req.params.id), { recursive: true, force: true })
    res.status(204).end()
  })

  app.get('/api/referencias/:id/quadros/:video/:arquivo', (req, res) => {
    const { id, video, arquivo } = req.params
    const nao_achou = () => new ErroOperacional('Quadro não encontrado.', 'Estude o vídeo de novo para gerar os quadros.', 404)
    if (!segmento_seguro(id) || !segmento_seguro(video) || !RE_QUADRO.test(arquivo)) throw nao_achou()
    const caminho = path.join(pasta_ref(id), 'quadros', video, arquivo)
    if (!existsSync(caminho)) throw nao_achou()
    res.type('image/jpeg').sendFile(caminho)
  })
}
