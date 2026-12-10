// executor-jobs · D-8 · Rota de exportação (spec export-video, fila-jobs): valida de forma
// síncrona (404; 422 com `problemas` por cena, sem criar job) e enfileira um job `exportar` batch,
// respondendo 202 `{ jobs: [{ id, referencia }] }` com a referência `export:<id>:final` (ou `:ep_<n>`).
// narracao-primeiro · 6.5 · Recusa (422 `problemas`) sem linha do tempo, desatualizada ou com arquivo citado faltando.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { DadosExportar } from './job_exportar'
import { ErroOperacional } from '../nucleo/erros'
import { listar_cenas } from '../roteiro/enredo'
import { agrupar_episodios, arquivo_final, audio_exigido, criar_sonda_com_cache, estado_final_episodio, ler_linha_gravada, mensagem_problemas, validar_arquivos_linha } from './montagem'
import { ler_linha_do_tempo } from '../linha_do_tempo/linhas_do_tempo'
import type { FuncaoSondar } from '../nucleo/executar_ffmpeg'
import { esquema_pedido_exportar, type EstadoMontagem } from '../../compartilhado/contratos/montagem'
import { pasta_cena, pasta_projeto } from '../nucleo/caminhos'
import { obter_projeto } from '../projetos/projetos'
import { assegurar_vozes } from '../voz/pendencias_voz'

export interface ContextoRotasExportar {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  // D13: sonda de duração injetável; sem ela a duração da cena cai na `duracao_cena_s` do projeto.
  sondar?: FuncaoSondar
}

export function registrar_rotas_exportar(app: Express, ctx: ContextoRotasExportar): void {
  const { banco, executor, resolver_workspace } = ctx
  const sondar_cache = criar_sonda_com_cache(ctx.sondar)
  const sondar: FuncaoSondar = ctx.sondar ?? (async () => null)

  app.post('/api/exportar/:id', async (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    // voz-exclusiva-personagem · D2 · personagem sem voz no modo "personagens" → 409, sem job.
    assegurar_vozes(banco, projeto.id)
    const workspace = resolver_workspace()
    const pedido = esquema_pedido_exportar.safeParse(req.body ?? {})
    if (!pedido.success) {
      throw new ErroOperacional('Pedido de exportação inválido.', 'Envie { "episodio": <número inteiro ≥ 1> } ou nada.', 400)
    }
    const episodio = pedido.data.episodio
    const { por_episodio, multi } = agrupar_episodios(banco, projeto.id, projeto.num_cenas)
    if (multi && episodio === undefined) {
      throw new ErroOperacional(
        'O projeto tem mais de um episódio e o pedido não indica qual exportar.',
        `Informe o episódio a exportar (${[...por_episodio.keys()].join(', ')}).`,
        422,
      )
    }
    if (episodio !== undefined && !por_episodio.has(episodio)) {
      throw new ErroOperacional(
        `O episódio ${episodio} não existe neste projeto.`,
        `Escolha um dos episódios do projeto (${[...por_episodio.keys()].join(', ')}).`,
        422,
      )
    }
    const numero = episodio ?? 1
    const ordens_ep = por_episodio.get(numero) ?? []
    // narracao-primeiro · 6.5 · D5 · O pedido olha só a linha do tempo do episódio e os arquivos que ela cita.
    const linha = await ler_linha_do_tempo({ banco, workspace, sondar }, projeto, numero, ordens_ep)
    if (!linha) {
      throw new ErroOperacional(
        `O episódio ${numero} ainda não tem linha do tempo.`,
        'Abra o Estúdio, acione "Montar linha do tempo" e exporte de novo.',
        422,
        { problemas: [{ campo: 'linha_do_tempo', mensagem: 'ainda não foi montada' }] },
      )
    }
    const problemas = validar_arquivos_linha(pasta_projeto(workspace, projeto.alias), linha.linha_do_tempo)
    if (linha.desatualizada) problemas.push({ campo: 'linha_do_tempo', mensagem: 'está desatualizada' })
    if (linha.desatualizada && problemas.length === 1) {
      throw new ErroOperacional(
        `A linha do tempo do episódio ${numero} está desatualizada.`,
        'Acione "Montar linha do tempo" no Estúdio para remontá-la e exporte de novo.',
        422,
        { problemas },
      )
    }
    if (problemas.length > 0) {
      const { erro, sugestao } = mensagem_problemas(problemas)
      throw new ErroOperacional(erro, sugestao, 422, { problemas })
    }
    const dados: DadosExportar = { alias: projeto.alias, workspace, linha_do_tempo: linha.linha_do_tempo }
    if (multi) {
      dados.episodio = episodio
      dados.multi_episodio = true
    }
    const referencia = multi ? `export:${projeto.id}:ep_${episodio}` : `export:${projeto.id}:final`
    const job = executor.enfileirar({
      nome: 'exportar',
      prioridade: 'batch',
      projeto_id: projeto.id,
      referencia,
      parametros: dados,
    })
    res.status(202).json({ jobs: [{ id: job.id, referencia }] })
  })

  // voz-e-montagem-na-tela · D13 · Estado da montagem: cenas (vídeo, duração, áudio, miniatura) e o
  // final (metadados de `video_final.json`). "Desatualizado" vem de `estado_final` (D12).
  app.get('/api/projetos/:id/montagem', async (req, res) => {
    const projeto = obter_projeto(banco, String(req.params.id))
    if (!projeto) {
      throw new ErroOperacional('Projeto não encontrado.', 'Confira o id do projeto.', 404)
    }
    const workspace = resolver_workspace()
    const por_ordem = new Map(listar_cenas(banco, projeto.id).map((c) => [c.ordem, c]))
    const id_url = encodeURIComponent(projeto.id)
    const url_de = (nome: string | null): string | null => (nome ? `/api/midia/${id_url}/${nome}` : null)
    const urls_arquivos = (e: { legenda_srt: string | null; legenda_vtt: string | null; audio: string | null }) => ({
      legenda_srt: url_de(e.legenda_srt),
      legenda_vtt: url_de(e.legenda_vtt),
      audio: url_de(e.audio),
    })
    const cenas: EstadoMontagem['cenas'] = []
    for (let ordem = 1; ordem <= projeto.num_cenas; ordem++) {
      const c = por_ordem.get(ordem)
      const dir = pasta_cena(workspace, projeto.alias, ordem)
      const caminho_video = path.join(dir, 'video.mp4')
      const video = existsSync(caminho_video)
      cenas.push({
        ordem,
        video,
        duracao_s: video ? ((await sondar_cache(caminho_video)) ?? c?.duracao_s ?? projeto.duracao_cena_s) : null,
        audio: existsSync(path.join(dir, 'audio.wav')),
        audio_exigido: audio_exigido({ texto_fala: c?.texto_fala ?? null, descricao: c?.descricao ?? '' }),
        miniatura: existsSync(path.join(dir, 'imagem.png')) ? `/api/midia/${id_url}/cena_${ordem}/imagem.png` : null,
      })
    }
    const pasta = pasta_projeto(workspace, projeto.alias)
    const { por_episodio, multi } = agrupar_episodios(banco, projeto.id, projeto.num_cenas)
    // Critério único do "final desatualizado" (montagem.ts): marca da linha usada no export + linha gravada desatualizada.
    const linha_desatualizada = async (numero: number): Promise<boolean> =>
      ler_linha_gravada(banco, projeto.id, numero)
        ? ((await ler_linha_do_tempo({ banco, workspace, sondar }, projeto, numero, por_episodio.get(numero) ?? []))?.desatualizada ?? false)
        : false
    const estado = estado_final_episodio(banco, pasta, projeto.id, 1, [], false, await linha_desatualizada(1))
    const titulos = new Map(
      (banco.prepare('SELECT numero, titulo FROM episodios WHERE projeto_id = ?').all(projeto.id) as Array<{ numero: number; titulo: string | null }>).map(
        (e) => [e.numero, e.titulo ?? ''],
      ),
    )
    // Metadados gravados pelo job ao lado do final (`video_final[_ep<n>].json`).
    const ler_meta = (nome: string): { duracao_s: number | null; criado_em: string | null; lufs: number | null } => {
      try {
        const m = JSON.parse(readFileSync(path.join(pasta, nome), 'utf8')) as { duracao_s?: unknown; criado_em?: unknown; lufs?: unknown }
        return {
          duracao_s: typeof m.duracao_s === 'number' ? m.duracao_s : null,
          criado_em: typeof m.criado_em === 'string' ? m.criado_em : null,
          lufs: typeof m.lufs === 'number' ? m.lufs : null,
        }
      } catch {
        return { duracao_s: null, criado_em: null, lufs: null }
      }
    }
    const meta = ler_meta('video_final.json')
    const episodios: EstadoMontagem['episodios'] = []
    for (const [numero, ordens] of por_episodio) {
      const arquivo = arquivo_final(numero, multi)
      const est = estado_final_episodio(banco, pasta, projeto.id, numero, ordens, multi, await linha_desatualizada(numero))
      // Duração do episódio = a da linha do tempo gravada; sem ela, a soma dos vídeos das cenas.
      const duracao_linha = ler_linha_gravada(banco, projeto.id, numero)?.duracao_s
      episodios.push({
        numero,
        titulo: titulos.get(numero) ?? '',
        cenas: ordens.length,
        duracao_s: duracao_linha ?? cenas.filter((c) => ordens.includes(c.ordem)).reduce((soma, c) => soma + (c.duracao_s ?? 0), 0),
        final: { url: `/api/midia/${id_url}/${arquivo}`, existe: est.presente, desatualizado: est.desatualizado, lufs: ler_meta(arquivo.replace(/\.mp4$/, '.json')).lufs, arquivos: urls_arquivos(est) },
      })
    }
    const resposta: EstadoMontagem = {
      cenas,
      final: {
        presente: estado.presente,
        caminho: estado.presente ? path.join(pasta, 'video_final.mp4') : null,
        url: estado.presente ? `/api/midia/${id_url}/video_final.mp4` : null,
        duracao_s: meta.duracao_s,
        tamanho_bytes: estado.tamanho_bytes,
        criado_em: meta.criado_em,
        lufs: meta.lufs,
        desatualizado: estado.desatualizado,
        arquivos: urls_arquivos(estado),
      },
      episodios,
    }
    res.json(resposta)
  })
}
