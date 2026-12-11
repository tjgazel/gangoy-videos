// estudio-shell-ui · Estado por cena do projeto (render e voz), lido do workspace
// e da fila de jobs. As rotas `estado-render` e `voz/:id/estado` e a pipeline
// (`calcular_pipeline`) compartilham estas funções (design §2).
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { listar_jobs, type StatusJob } from '../fila/fila_jobs'
import { obter_projeto } from './projetos'
import { NOME_REFERENCIA, url_ficha } from '../personagens/referencia_ficha'
import { listar_personagens, so_personagens } from '../personagens/personagens'
import { pendencias_voz } from '../voz/voz'
import { listar_cenas } from '../roteiro/enredo'
import { ORDEM_ETAPAS, type Etapa, type IdEtapa, type Pipeline } from '../../compartilhado/contratos/pipeline'
import { pasta_cena, pasta_projeto } from '../nucleo/caminhos'
import { episodio_com_linha_desatualizada } from '../linha_do_tempo/linhas_do_tempo'
import { agrupar_episodios, audio_exigido, estado_final_episodio } from '../montagem/montagem'
import { prompt_da_cena } from '../midia/prompt_cena'
import type { ReferenciaCena } from '../midia/referencias_cena'
import { assinatura_imagem_atual, assinatura_video_atual, assinatura_voz_atual } from '../midia/assinatura_cena'

// Parte do projeto que o serviço precisa (um `Projeto` completo também serve).
export interface ProjetoEstado {
  id: string
  alias: string
  num_cenas: number
}

export interface EstadoRenderCena {
  ordem: number
  imagem: boolean
  imagem_atualizada_em: number | null
  video: boolean
  // video-ken-burns · D-7 · URL de /api/midia com `?v=<mtime>` (fura o cache ao refazer); null sem vídeo.
  video_url: string | null
  // episodio-editavel 1.4 · true só com o arquivo presente, assinatura gravada não nula e diferente da atual.
  imagem_desatualizada: boolean
  video_desatualizado: boolean
  // referencias-visuais · 4.4 · referências que a imagem da cena consulta (até 4, na ordem de uso) e nomes das
  // fichas presentes sem referência aprovada; vazios sem o banco.
  referencias: Array<ReferenciaCena & { url: string }>
  sem_referencia: string[]
}

export interface EstadoRenderFinal {
  presente: boolean
  caminho: string | null
  tamanho_bytes: number | null
}

export interface EstadoVozCena {
  ordem: number
  status: StatusJob | null
  audio: boolean
  atualizado_em: string | null // mtime ISO do audio.wav; null sem áudio
  // episodio-editavel 1.4 · true só com o áudio presente, assinatura gravada não nula e diferente da atual.
  desatualizada: boolean
}

// Assinaturas gravadas pelos jobs na cena (null = mídia antiga ou nunca gerada) e `criado_em` (ms) da cena.
function assinaturas_gravadas(banco: DatabaseSync, projeto_id: string, ordem: number) {
  const l = banco
    .prepare('SELECT assinatura_voz AS voz, assinatura_imagem AS imagem, assinatura_video AS video, criado_em FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto_id, ordem) as { voz: string | null; imagem: string | null; video: string | null; criado_em: number | null } | undefined
  return { voz: l?.voz ?? null, imagem: l?.imagem ?? null, video: l?.video ?? null, criado_em: l?.criado_em ?? null }
}

// Folga (ms) para não marcar a mídia gerada logo depois da criação da cena.
const FOLGA_CRIACAO_MS = 2000

// Mídia mais antiga que a cena (cena recriada na mesma pasta `cena_N`) é herança da cena antiga.
function anterior_a_cena(caminho: string, criado_em: number | null): boolean {
  return criado_em !== null && statSync(caminho).mtimeMs < criado_em - FOLGA_CRIACAO_MS
}

// imagem.png / video.mp4 de cada cena (1..num_cenas) no workspace. Com o `banco`, também compara as
// assinaturas gravadas com as atuais; sem ele, os campos de desatualização ficam `false`.
// A assinatura da imagem é o prompt montado, o motor e as referências usadas (referencias-visuais · 4.2): sem LoRA.
export function estado_render_cenas(
  projeto: ProjetoEstado,
  workspace: string,
  banco?: DatabaseSync,
): EstadoRenderCena[] {
  const completo = banco ? obter_projeto(banco, projeto.id) : null
  return Array.from({ length: projeto.num_cenas }, (_, i) => {
    const ordem = i + 1
    const dir = pasta_cena(workspace, projeto.alias, ordem)
    const caminho_imagem = path.join(dir, 'imagem.png')
    const imagem = existsSync(caminho_imagem)
    const caminho_video = path.join(dir, 'video.mp4')
    const video = existsSync(caminho_video)
    const gravadas = banco && completo ? assinaturas_gravadas(banco, projeto.id, ordem) : null
    const imagem_desatualizada =
      imagem && !!gravadas &&
      (gravadas.imagem !== null ? gravadas.imagem !== assinatura_imagem_atual(banco!, completo!, ordem) : anterior_a_cena(caminho_imagem, gravadas.criado_em))
    const video_desatualizado =
      video && !!gravadas &&
      (gravadas.video !== null ? gravadas.video !== assinatura_video_atual(banco!, completo!, ordem, workspace) : anterior_a_cena(caminho_video, gravadas.criado_em))
    const montado = banco && completo ? prompt_da_cena(banco, completo, ordem) : null
    return {
      ordem,
      imagem,
      imagem_atualizada_em: imagem ? statSync(caminho_imagem).mtimeMs : null,
      video,
      video_url: video ? `/api/midia/${encodeURIComponent(projeto.id)}/cena_${ordem}/video.mp4?v=${statSync(caminho_video).mtimeMs}` : null,
      imagem_desatualizada,
      video_desatualizado,
      referencias: (montado?.referencias ?? []).map((r) => ({ ...r, url: url_ficha(projeto.id, r.ficha_id, NOME_REFERENCIA, r.aprovada_em) })),
      sem_referencia: montado?.sem_referencia ?? [],
    }
  })
}

// video_final.mp4 do projeto: presença, caminho e tamanho.
export function estado_render_final(projeto: ProjetoEstado, workspace: string): EstadoRenderFinal {
  const caminho_final = path.join(pasta_projeto(workspace, projeto.alias), 'video_final.mp4')
  const presente = existsSync(caminho_final)
  return {
    presente,
    caminho: presente ? caminho_final : null,
    tamanho_bytes: presente ? statSync(caminho_final).size : null,
  }
}

// Status do ÚLTIMO job `sintetizar_voz` da cena (null = nunca sintetizada) + audio.wav.
export function estado_voz_cenas(
  banco: DatabaseSync,
  projeto: ProjetoEstado,
  workspace: string,
): EstadoVozCena[] {
  const jobs = listar_jobs(banco) // criado_em ASC, id ASC — o último é o mais recente
  const completo = obter_projeto(banco, projeto.id)
  return Array.from({ length: projeto.num_cenas }, (_, i) => {
    const ordem = i + 1
    const referencia = `voz:${projeto.id}:cena_${ordem}`
    const ultimo = jobs.filter((j) => j.nome === 'sintetizar_voz' && j.referencia === referencia).at(-1)
    const wav = path.join(pasta_cena(workspace, projeto.alias, ordem), 'audio.wav')
    const audio = existsSync(wav)
    const gravadas = assinaturas_gravadas(banco, projeto.id, ordem)
    const desatualizada =
      audio && !!completo &&
      (gravadas.voz !== null ? gravadas.voz !== assinatura_voz_atual(banco, completo, ordem) : anterior_a_cena(wav, gravadas.criado_em))
    return {
      ordem,
      status: ultimo ? ultimo.status : null,
      audio,
      atualizado_em: audio ? statSync(wav).mtime.toISOString() : null,
      desatualizada,
    }
  })
}

// ───────────────────────── Pipeline do projeto (design §1) ─────────────────────────

const MOTIVO_ROTEIRO = 'Gere o roteiro primeiro.'
const MOTIVO_ENREDO_FALHOU = 'A geração do enredo falhou.'
const MOTIVO_APROVAR_PLANO = 'Revise e aprove o plano para gerar o episódio 1.'

// projetos-e-cast · D-7 · episodios-e-documento · 4.5 · Estado da etapa `roteiro` pelos jobs com
// referência `enredo:<id>:*` (fase 1 `final` e blocos `ep_<n>_b<k>`; só banco, sem Ollama).
// Algum pendente/executando → andamento (uma re-geração sobrepõe cenas antigas); o mais recente
// em erro → erro com a mensagem do job (citando "episódio N" quando for `ep_<n>`); senão
// (concluido, interrompido ou sem job) → plano gravado (há episódios) sem aprovação → pendente com
// motivo para aprovar; senão regra antiga pelas cenas.
function estado_roteiro(
  banco: DatabaseSync,
  projeto_id: string,
  tem_roteiro: boolean,
): { estado: 'andamento' | 'erro' | 'pronta' | 'pendente'; motivo?: string } {
  const prefixo = `enredo:${projeto_id}:`
  const jobs = listar_jobs(banco).filter((j) => j.referencia?.startsWith(prefixo))
  if (jobs.some((j) => j.status === 'pendente' || j.status === 'executando')) return { estado: 'andamento' }
  const ultimo = jobs.at(-1)
  if (ultimo?.status === 'erro') {
    const mensagem = ultimo.mensagem || MOTIVO_ENREDO_FALHOU
    // 4.10 · D9: `ep_<n>_b<k>` cita o bloco; o antigo `ep_<n>` só o episódio.
    const ep = /^ep_(\d+)(?:_b(\d+))?$/.exec(ultimo.referencia!.slice(prefixo.length))
    const onde = ep ? (ep[2] ? `episódio ${ep[1]} (bloco ${ep[2]})` : `episódio ${ep[1]}`) : null
    return { estado: 'erro', motivo: onde ? `Falha no ${onde}: ${mensagem}` : mensagem }
  }
  const { n } = banco.prepare('SELECT COUNT(*) AS n FROM episodios WHERE projeto_id = ?').get(projeto_id) as { n: number }
  const linha = banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get(projeto_id) as
    | { plano_aprovado_em: number | null }
    | undefined
  if (n > 0 && linha?.plano_aprovado_em === null) return { estado: 'pendente', motivo: MOTIVO_APROVAR_PLANO }
  return { estado: tem_roteiro ? 'pronta' : 'pendente' }
}
const MOTIVO_CENAS = 'Gere as cenas primeiro.'

// Motivo de a montagem estar bloqueada, citando o que falta.
function motivo_montagem(render_pronta: boolean, voz_pronta: boolean): string {
  if (!render_pronta && !voz_pronta) return 'Renderize todas as cenas e sintetize a voz primeiro.'
  if (!voz_pronta) return 'Sintetize a voz de todas as cenas primeiro.'
  return 'Renderize todas as cenas primeiro.'
}

// Calcula as seis etapas do projeto a partir do banco e do workspace.
// O projeto precisa existir (a rota responde 404 antes de chamar).
export function calcular_pipeline(banco: DatabaseSync, projeto_id: string, workspace: string): Pipeline {
  const projeto = obter_projeto(banco, projeto_id)
  if (!projeto) throw new Error(`Projeto não encontrado: ${projeto_id}`)

  const lista_cenas = listar_cenas(banco, projeto.id)
  const cenas_banco = lista_cenas.length
  const fichas_personagem = so_personagens(listar_personagens(banco, projeto.id))
  const personagens = fichas_personagem.length
  // voz-exclusiva-personagem · D1 · mesma regra do bloqueio das rotas (`assegurar_vozes`).
  const personagens_sem_voz = pendencias_voz(fichas_personagem, projeto.modo_voz)
  const render = estado_render_cenas(projeto, workspace)
  const voz = estado_voz_cenas(banco, projeto, workspace)
  // D12: uma regra só para "final presente/desatualizado" (a mesma de GET /montagem), por episódio.
  const { por_episodio, multi } = agrupar_episodios(banco, projeto.id, projeto.num_cenas)
  const pasta_final = pasta_projeto(workspace, projeto.alias)
  const finais = [...por_episodio].map(([n, ordens]) =>
    estado_final_episodio(banco, pasta_final, projeto.id, n, ordens, multi, episodio_com_linha_desatualizada(banco, workspace, projeto, n, ordens)),
  )

  const roteiro_pronta = projeto.enredo !== null && cenas_banco > 0
  const cenas_pronta = cenas_banco > 0
  const total_cenas = projeto.num_cenas

  const etapas = new Map<IdEtapa, Etapa>()

  // As etapas seguintes dependem do conteúdo gravado (`roteiro_pronta`), não do job: uma
  // re-geração em andamento ou com erro não bloqueia o que já existe.
  const roteiro = estado_roteiro(banco, projeto.id, roteiro_pronta)
  etapas.set('roteiro', {
    id: 'roteiro',
    estado: roteiro.estado,
    feitas: roteiro_pronta ? 1 : 0,
    total: 1,
    ...(roteiro.motivo ? { motivo: roteiro.motivo } : {}),
  })

  // Sem roteiro tudo o que vem depois fica bloqueado com o mesmo motivo; com roteiro
  // mas sem cenas, bloqueiam as etapas que dependem das cenas.
  const bloqueio_roteiro = roteiro_pronta ? undefined : MOTIVO_ROTEIRO
  const bloqueio_cenas = bloqueio_roteiro ?? (cenas_pronta ? undefined : MOTIVO_CENAS)

  const bloqueada = (id: IdEtapa, motivo: string, total: number): Etapa => ({
    id,
    estado: 'bloqueada',
    feitas: 0,
    total,
    motivo,
  })

  etapas.set(
    'personagens',
    bloqueio_roteiro
      ? bloqueada('personagens', bloqueio_roteiro, 0)
      : personagens === 0 && !tem_falante(banco, projeto.id)
        ? // Roteiro narrado sem personagens: nada a fazer nesta etapa (não vira destino do redirect).
          { id: 'personagens', estado: 'pronta', feitas: 0, total: 0, motivo: 'Roteiro narrado, sem personagens.' }
        : {
            id: 'personagens',
            estado: personagens >= 1 ? 'pronta' : 'pendente',
            feitas: personagens,
            total: personagens,
          },
  )

  etapas.set(
    'cenas',
    bloqueio_roteiro
      ? bloqueada('cenas', bloqueio_roteiro, total_cenas)
      : {
          id: 'cenas',
          estado: cenas_pronta ? 'pronta' : 'pendente',
          feitas: cenas_banco,
          total: total_cenas,
        },
  )

  // Cena sem fala (texto falado vazio, mesma regra de `audio_exigido`) sai em silêncio: não entra
  // na conta da voz nem bloqueia a montagem.
  const ordens_com_fala = new Set(lista_cenas.filter(audio_exigido).map((c) => c.ordem))
  const voz_com_fala = voz.filter((c) => ordens_com_fala.has(c.ordem))
  const voz_total = voz_com_fala.length
  const voz_feitas = voz_com_fala.filter((c) => c.audio).length
  let voz_pronta = false
  if (bloqueio_cenas) {
    etapas.set('voz', bloqueada('voz', bloqueio_cenas, total_cenas))
  } else {
    const ativa = voz_com_fala.some((c) => c.status === 'pendente' || c.status === 'executando')
    const com_erro = voz_com_fala.some((c) => c.status === 'erro')
    voz_pronta = voz_feitas === voz_total
    const estado = ativa ? 'andamento' : com_erro ? 'erro' : voz_pronta ? 'pronta' : 'pendente'
    etapas.set('voz', {
      id: 'voz',
      estado,
      feitas: voz_feitas,
      total: voz_total,
      ...(voz_total === 0 ? { motivo: 'Roteiro sem falas.' } : {}),
    })
  }

  const render_feitas = render.filter((c) => c.video).length
  let render_pronta = false
  if (bloqueio_cenas) {
    etapas.set('render', bloqueada('render', bloqueio_cenas, total_cenas))
  } else {
    render_pronta = total_cenas > 0 && render_feitas === total_cenas
    etapas.set('render', {
      id: 'render',
      estado: render_pronta ? 'pronta' : 'pendente',
      feitas: render_feitas,
      total: total_cenas,
    })
  }

  if (bloqueio_cenas) {
    etapas.set('montagem', bloqueada('montagem', bloqueio_cenas, finais.length))
  } else if (!render_pronta || !voz_pronta || personagens_sem_voz.length > 0) {
    const motivos = [
      ...(!render_pronta || !voz_pronta ? [motivo_montagem(render_pronta, voz_pronta)] : []),
      ...(personagens_sem_voz.length > 0 ? [`Falta voz para: ${personagens_sem_voz.join(', ')}.`] : []),
    ]
    etapas.set('montagem', bloqueada('montagem', motivos.join(' '), finais.length))
  } else {
    const feitas = finais.filter((f) => f.presente && !f.desatualizado).length
    const pronta = feitas === finais.length
    etapas.set('montagem', {
      id: 'montagem',
      estado: pronta ? 'pronta' : 'pendente',
      feitas,
      total: finais.length,
      ...(finais.some((f) => f.desatualizado) ? { motivo: 'desatualizado — exporte de novo' } : {}),
    })
  }

  return { etapas: ORDEM_ETAPAS.map((id) => etapas.get(id) as Etapa), personagens_sem_voz }
}

// Alguma cena tem falante que não é o narrador (então o projeto precisa de personagens).
function tem_falante(banco: DatabaseSync, projeto_id: string): boolean {
  const linha = banco
    .prepare(
      "SELECT 1 AS existe FROM cenas WHERE projeto_id = ? AND falante IS NOT NULL AND TRIM(falante) <> '' AND LOWER(TRIM(falante)) <> 'narrador' LIMIT 1",
    )
    .get(projeto_id)
  return linha !== undefined
}
