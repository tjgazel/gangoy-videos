// estudar-referencias · 3.3 e descobrir-canais · 5.2 · Cadastro da referência por link e enfileiramento do
// estudo (spec estudo-referencias: "Cadastro da referência", "Estudo de um vídeo" e "Estudo automático
// ao cadastrar"; design D2 e D11). Extraído das rotas para ser reutilizado pelo radar ("Estudar" um
// candidato): quem chama é a função, não o HTTP. Com `estudar`, o estudo dos vídeos pré-selecionados é
// enfileirado quando a listagem do canal termina; se a listagem falha, a referência fica em `erro` e
// nada é enfileirado.
import type { DatabaseSync } from 'node:sqlite'
import type { Referencia } from '../../compartilhado/contratos/referencias'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { listar_jobs } from '../fila/fila_jobs'
import type { SondaDownload } from '../ferramentas/instalar_download'
import { ErroOperacional } from '../nucleo/erros'
import { criar_referencias, type Referencias } from './referencias'
import { MSG_URL_INVALIDA, normalizar_url_youtube, type YoutubeDownload } from './youtube_download'

export const MSG_FERRAMENTA_DOWNLOAD = 'Instale a ferramenta de download de vídeos em Sistema.'
const NOME_JOB_ESTUDAR = 'estudar_video'

export const erro_ferramenta = (): ErroOperacional =>
  new ErroOperacional(MSG_FERRAMENTA_DOWNLOAD, 'Abra Sistema e instale o download de vídeos.', 409)

const msg_erro = (e: unknown, padrao: string): string =>
  e instanceof ErroOperacional ? e.mensagem : e instanceof Error && e.message ? e.message : padrao

export interface ContextoCadastroReferencia {
  banco: DatabaseSync
  executor: Pick<ExecutorJobs, 'enfileirar'>
  sondar_download: () => Promise<SondaDownload>
  youtube: () => Pick<YoutubeDownload, 'listar_canal' | 'obter_video'>
}

export interface ResultadoCadastro {
  referencia: Referencia
  criada: boolean
}

export function criar_cadastro_referencia(ctx: ContextoCadastroReferencia) {
  const refs = (): Referencias => criar_referencias({ banco: ctx.banco })

  async function ferramenta_pronta(): Promise<boolean> {
    try { return (await ctx.sondar_download()).estado === 'pronto' } catch { return false }
  }

  // Um job `estudar_video` por vídeo selecionado e ainda sem ficha, sem repetir o que já está na fila;
  // a referência passa a `estudando` se algo entrou. Devolve quantos jobs entraram.
  // `refazer` (vozes-das-referencias · 2.3 · D9): enfileira todos os selecionados, com ou sem ficha.
  function enfileirar_estudo(ref: Referencia, refazer = false): number {
    const ativos = new Set(
      listar_jobs(ctx.banco)
        .filter((j) => j.nome === NOME_JOB_ESTUDAR && (j.status === 'pendente' || j.status === 'executando'))
        .map((j) => j.referencia),
    )
    let jobs = 0
    for (const v of ref.videos) {
      if (!v.selecionado || (v.ficha && !refazer)) continue
      const referencia = `video:${ref.id}:${v.video_id}`
      if (ativos.has(referencia)) continue
      ctx.executor.enfileirar({
        nome: NOME_JOB_ESTUDAR,
        prioridade: 'batch',
        projeto_id: null,
        referencia,
        parametros: ref.tipo === 'arquivo'
          ? { referencia_id: ref.id, video_id: v.video_id, arquivo_local: v.titulo }
          : { referencia_id: ref.id, video_id: v.video_id },
      })
      jobs++
    }
    if (jobs > 0) refs().definir_estado(ref.id, 'estudando')
    return jobs
  }

  // `POST /api/referencias/:id/estudar`: exige a listagem pronta e a ferramenta (exceto no arquivo local).
  async function estudar(ref: Referencia, refazer = false): Promise<number> {
    if (ref.estado === 'listando') {
      throw new ErroOperacional('A lista de vídeos ainda está carregando.', 'Espere a listagem terminar e estude de novo.', 409)
    }
    if (ref.tipo !== 'arquivo' && !(await ferramenta_pronta())) throw erro_ferramenta()
    return enfileirar_estudo(ref, refazer)
  }

  // Listagem em segundo plano (a resposta 201 já saiu): erro vira estado `erro` com a mensagem.
  function listar_em_segundo_plano(id: string, tipo: 'canal' | 'video', url: string, estudar_ao_fim: boolean): void {
    void (async () => {
      const r = refs()
      try {
        const yt = ctx.youtube()
        if (tipo === 'canal') {
          const achado = { nome: '' }
          const itens = await yt.listar_canal(url, (n) => { achado.nome = n })
          if (achado.nome) r.definir_nome(id, achado.nome)
          r.gravar_videos(id, itens)
        } else {
          const item = await yt.obter_video(url)
          r.definir_nome(id, item.titulo)
          r.gravar_videos(id, [item])
        }
        const pronta = estudar_ao_fim ? r.obter(id) : null
        if (pronta) enfileirar_estudo(pronta)
      } catch (e: unknown) {
        try { r.definir_estado(id, 'erro', msg_erro(e, 'Não foi possível listar os vídeos.')) } catch { /* referência apagada */ }
      }
    })()
  }

  // Link novo: cria a referência (201 do ponto de vista da rota) e lista em segundo plano. Link já
  // cadastrado: devolve a existente e, com `estudar`, estuda só o que ainda não tem ficha (sem trocar a
  // seleção); se ela ainda está listando, a listagem já em curso não é refeita.
  async function cadastrar(url: string, estudar_ao_fim: boolean): Promise<ResultadoCadastro> {
    const n = normalizar_url_youtube(url)
    if (!n) throw new ErroOperacional(MSG_URL_INVALIDA, 'Cole o link de um canal (/@nome) ou de um vídeo.', 400)
    const r = refs()
    const existente = r.obter_por_url(n.url)
    if (existente) {
      if (!estudar_ao_fim || existente.estado === 'listando') return { referencia: existente, criada: false }
      if (!(await ferramenta_pronta())) throw erro_ferramenta()
      enfileirar_estudo(existente)
      return { referencia: r.obter(existente.id)!, criada: false }
    }
    if (!(await ferramenta_pronta())) throw erro_ferramenta()
    const referencia = r.criar({ tipo: n.tipo, url: n.url, nome: n.url })
    listar_em_segundo_plano(referencia.id, n.tipo, n.url, estudar_ao_fim)
    return { referencia, criada: true }
  }

  return { cadastrar, estudar, ferramenta_pronta }
}

export type CadastroReferencia = ReturnType<typeof criar_cadastro_referencia>
