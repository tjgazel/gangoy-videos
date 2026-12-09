// estudar-referencias · 1.3 · D2 · D8 · Repositório das referências (spec estudo-referencias:
// "Cadastro da referência" e "Seleção dos vídeos do canal"). Tabelas `referencias` e
// `referencias_videos` (migration 039). A url chega já normalizada (normalizar_url_youtube) e
// repetir uma url devolve a referência existente. A pré-seleção 3+2 é a função pura `preselecionar`.
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import {
  MAX_SELECAO,
  MIN_SELECAO,
  type CanalDaReferencia,
  PADRAO_OUTLIERS,
  PADRAO_RECENTES,
  type EstadoReferencia,
  type EstadoVideoReferencia,
  type FichaCanal,
  type FichaVideo,
  type Referencia,
  type TipoReferencia,
  type VideoReferencia,
} from '../../compartilhado/contratos/referencias'
import { ErroOperacional } from '../nucleo/erros'

const ANO_MS = 365 * 86_400_000

// Item da listagem do canal (mesmo formato de ItemVideo em youtube_download.ts).
export interface ItemListagem {
  id: string
  titulo: string
  duracao_s: number
  views: number | null
  publicado_em: string | null
}

export interface DadosReferencia {
  tipo: TipoReferencia
  url: string | null
  nome: string
}

export interface DepsReferencias {
  banco: DatabaseSync
  agora?: () => number
  gerar_id?: () => string
}

export interface Referencias {
  listar(): Referencia[]
  obter(id: string): Referencia | null
  obter_por_url(url: string): Referencia | null
  criar(dados: DadosReferencia): Referencia
  gravar_videos(id: string, itens: ItemListagem[]): Referencia
  definir_selecao(id: string, video_ids: string[]): Referencia
  definir_estado(id: string, estado: EstadoReferencia, erro?: string | null): Referencia
  definir_estado_video(id: string, video_id: string, estado: EstadoVideoReferencia, erro?: string | null): Referencia
  gravar_ficha_video(id: string, video_id: string, ficha: FichaVideo): Referencia
  gravar_ficha_canal(id: string, ficha: FichaCanal): Referencia
  // estudar-referencias · 3.1 · Idioma detectado pela fala; só grava quando ainda está nulo.
  definir_idioma_se_nulo(id: string, idioma: string): Referencia
  definir_nome(id: string, nome: string): Referencia
  excluir(id: string): void
}

const data_ms = (iso: string | null): number | null => {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isNaN(t) ? null : t
}

// D2 · Pré-seleção: os 3 de maior views/média entre os publicados nos últimos 12 meses com views
// conhecidas, e depois os 2 mais recentes ainda não escolhidos (pela data; se algum não tem data,
// pela ordem da listagem, que já vem do mais recente). Menos de 5 itens: todos.
export function preselecionar(itens: ItemListagem[], agora: number): string[] {
  const validos = itens.filter((i) => i.duracao_s > 0)
  const total = PADRAO_OUTLIERS + PADRAO_RECENTES
  if (validos.length < total) return validos.map((i) => i.id)

  const ano = validos.filter((i) => {
    const t = data_ms(i.publicado_em)
    return i.views !== null && t !== null && t >= agora - ANO_MS && t <= agora
  })
  const media = ano.reduce((s, i) => s + (i.views ?? 0), 0) / (ano.length || 1)
  const outliers = media > 0
    ? ano
      .map((i, ordem) => ({ id: i.id, razao: (i.views ?? 0) / media, ordem }))
      .sort((a, b) => b.razao - a.razao || a.ordem - b.ordem)
      .slice(0, PADRAO_OUTLIERS)
      .map((o) => o.id)
    : []

  const escolhidos = new Set(outliers)
  const restantes = validos.filter((i) => !escolhidos.has(i.id))
  const todos_com_data = restantes.every((i) => data_ms(i.publicado_em) !== null)
  const recentes = todos_com_data
    ? restantes
      .map((i, ordem) => ({ id: i.id, t: data_ms(i.publicado_em)!, ordem }))
      .sort((a, b) => b.t - a.t || a.ordem - b.ordem)
      .map((r) => r.id)
    : restantes.map((i) => i.id)
  // Se faltar outlier (poucos vídeos no último ano), os recentes completam os 5.
  return [...outliers, ...recentes.slice(0, total - outliers.length)]
}

interface LinhaRef {
  id: string
  tipo: TipoReferencia
  url: string | null
  nome: string
  idioma: string | null
  estado: EstadoReferencia
  erro: string | null
  ficha_canal: string | null
  criada_em: number | bigint
  atualizada_em: number | bigint
}

interface LinhaVideo {
  id: string
  referencia_id: string
  video_id: string
  titulo: string
  duracao_s: number
  views: number | bigint | null
  publicado_em: string | null
  selecionado: number | bigint
  estado: EstadoVideoReferencia
  erro: string | null
  ficha: string | null
  atualizada_em: number | bigint
}

function invalido(mensagem: string, sugestao: string): ErroOperacional {
  return new ErroOperacional(mensagem, sugestao, 400)
}

export function criar_referencias(deps: DepsReferencias): Referencias {
  const { banco } = deps
  const agora = deps.agora ?? Date.now
  const gerar_id = deps.gerar_id ?? randomUUID

  const para_video = (l: LinhaVideo): VideoReferencia => ({
    id: l.id,
    referencia_id: l.referencia_id,
    video_id: l.video_id,
    titulo: l.titulo,
    duracao_s: Number(l.duracao_s),
    views: l.views === null ? null : Number(l.views),
    publicado_em: l.publicado_em,
    selecionado: Number(l.selecionado) === 1,
    estado: l.estado,
    erro: l.erro,
    ficha: l.ficha === null ? null : (JSON.parse(l.ficha) as FichaVideo),
    atualizada_em: Number(l.atualizada_em),
  })

  const videos_de = (id: string): VideoReferencia[] =>
    (banco.prepare('SELECT * FROM referencias_videos WHERE referencia_id = ? ORDER BY rowid').all(id) as unknown as LinhaVideo[])
      .map(para_video)

  const canais_de = (id: string): CanalDaReferencia[] =>
    (banco.prepare(`SELECT c.id, c.nome FROM canal_referencias cr JOIN canais c ON c.id = cr.canal_id
                    WHERE cr.referencia_id = ? ORDER BY c.nome`).all(id) as unknown as CanalDaReferencia[])
      .map((c) => ({ id: c.id, nome: c.nome }))

  const para_ref = (l: LinhaRef): Referencia => ({
    id: l.id,
    tipo: l.tipo,
    url: l.url,
    nome: l.nome,
    idioma: l.idioma,
    estado: l.estado,
    erro: l.erro,
    ficha_canal: l.ficha_canal === null ? null : (JSON.parse(l.ficha_canal) as FichaCanal),
    criada_em: Number(l.criada_em),
    atualizada_em: Number(l.atualizada_em),
    videos: videos_de(l.id),
    canais: canais_de(l.id),
  })

  const obter = (id: string): Referencia | null => {
    const l = banco.prepare('SELECT * FROM referencias WHERE id = ?').get(id) as unknown as LinhaRef | undefined
    return l ? para_ref(l) : null
  }

  const exigir = (id: string): Referencia => {
    const r = obter(id)
    if (!r) throw new ErroOperacional('Referência não encontrada.', 'Atualize a lista de referências.', 404)
    return r
  }

  const exigir_video = (id: string, video_id: string): void => {
    exigir(id)
    const v = banco.prepare('SELECT 1 FROM referencias_videos WHERE referencia_id = ? AND video_id = ?').get(id, video_id)
    if (!v) throw new ErroOperacional('Vídeo não encontrado nesta referência.', 'Liste o canal de novo.', 404)
  }

  const tocar = (id: string): void => {
    banco.prepare('UPDATE referencias SET atualizada_em = ? WHERE id = ?').run(agora(), id)
  }

  const transacao = <T>(fn: () => T): T => {
    banco.exec('BEGIN')
    try {
      const r = fn()
      banco.exec('COMMIT')
      return r
    } catch (e) {
      banco.exec('ROLLBACK')
      throw e
    }
  }

  const obter_por_url = (url: string): Referencia | null => {
    const l = banco.prepare('SELECT * FROM referencias WHERE url = ?').get(url) as unknown as LinhaRef | undefined
    return l ? para_ref(l) : null
  }

  return {
    listar: () =>
      (banco.prepare('SELECT * FROM referencias ORDER BY criada_em DESC, rowid DESC').all() as unknown as LinhaRef[]).map(para_ref),

    obter,
    obter_por_url,

    criar(dados) {
      if (dados.url !== null) {
        const existente = obter_por_url(dados.url)
        if (existente) return existente
      }
      const nome = String(dados.nome ?? '').trim() || (dados.url ?? 'Referência')
      const id = gerar_id()
      const t = agora()
      banco
        .prepare(`INSERT INTO referencias (id, tipo, url, nome, estado, criada_em, atualizada_em)
          VALUES (?, ?, ?, ?, 'listando', ?, ?)`)
        .run(id, dados.tipo, dados.url, nome, t, t)
      return obter(id)!
    },

    // Upsert pelos itens da listagem (título, duração, views e data se atualizam; seleção, estado
    // e ficha ficam). A pré-seleção só é aplicada se nenhum vídeo estiver selecionado ainda.
    // Uma referência em `listando` passa a `pronta`.
    gravar_videos(id, itens) {
      exigir(id)
      const t = agora()
      transacao(() => {
        const upsert = banco.prepare(`INSERT INTO referencias_videos
            (id, referencia_id, video_id, titulo, duracao_s, views, publicado_em, selecionado, estado, atualizada_em)
          VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'pendente', ?)
          ON CONFLICT (referencia_id, video_id) DO UPDATE SET titulo = excluded.titulo,
            duracao_s = excluded.duracao_s, views = excluded.views, publicado_em = excluded.publicado_em,
            atualizada_em = excluded.atualizada_em`)
        for (const i of itens) upsert.run(gerar_id(), id, i.id, i.titulo, i.duracao_s, i.views, i.publicado_em, t)
        const ja = banco.prepare('SELECT COUNT(*) AS n FROM referencias_videos WHERE referencia_id = ? AND selecionado = 1').get(id) as { n: number }
        if (Number(ja.n) === 0) {
          const marcar = banco.prepare('UPDATE referencias_videos SET selecionado = 1 WHERE referencia_id = ? AND video_id = ?')
          for (const v of preselecionar(itens, t)) marcar.run(id, v)
        }
        banco.prepare("UPDATE referencias SET estado = CASE WHEN estado = 'listando' THEN 'pronta' ELSE estado END, atualizada_em = ? WHERE id = ?").run(t, id)
      })
      return obter(id)!
    },

    definir_selecao(id, video_ids) {
      const ref = exigir(id)
      const ids = [...new Set(video_ids)]
      if (ids.length < MIN_SELECAO || ids.length > MAX_SELECAO) {
        throw invalido(`Escolha de ${MIN_SELECAO} a ${MAX_SELECAO} vídeos.`, 'Marque pelo menos 1 e no máximo 10 vídeos.')
      }
      const existentes = new Set(ref.videos.map((v) => v.video_id))
      if (ids.some((v) => !existentes.has(v))) {
        throw invalido('Há vídeos que não são desta referência.', 'Atualize a lista e escolha de novo.')
      }
      transacao(() => {
        banco.prepare('UPDATE referencias_videos SET selecionado = 0 WHERE referencia_id = ?').run(id)
        const marcar = banco.prepare('UPDATE referencias_videos SET selecionado = 1 WHERE referencia_id = ? AND video_id = ?')
        for (const v of ids) marcar.run(id, v)
        tocar(id)
      })
      return obter(id)!
    },

    definir_estado(id, estado, erro = null) {
      exigir(id)
      banco.prepare('UPDATE referencias SET estado = ?, erro = ?, atualizada_em = ? WHERE id = ?').run(estado, erro, agora(), id)
      return obter(id)!
    },

    definir_estado_video(id, video_id, estado, erro = null) {
      exigir_video(id, video_id)
      banco
        .prepare('UPDATE referencias_videos SET estado = ?, erro = ?, atualizada_em = ? WHERE referencia_id = ? AND video_id = ?')
        .run(estado, erro, agora(), id, video_id)
      return obter(id)!
    },

    // Sobrescreve a ficha do vídeo (uma por vídeo) e o marca como estudado.
    gravar_ficha_video(id, video_id, ficha) {
      exigir_video(id, video_id)
      banco
        .prepare(`UPDATE referencias_videos SET ficha = ?, estado = 'estudado', erro = NULL, atualizada_em = ?
          WHERE referencia_id = ? AND video_id = ?`)
        .run(JSON.stringify(ficha), agora(), id, video_id)
      return obter(id)!
    },

    gravar_ficha_canal(id, ficha) {
      exigir(id)
      banco.prepare('UPDATE referencias SET ficha_canal = ?, atualizada_em = ? WHERE id = ?').run(JSON.stringify(ficha), agora(), id)
      return obter(id)!
    },

    definir_idioma_se_nulo(id, idioma) {
      exigir(id)
      banco.prepare('UPDATE referencias SET idioma = ?, atualizada_em = ? WHERE id = ? AND idioma IS NULL').run(idioma, agora(), id)
      return obter(id)!
    },

    definir_nome(id, nome) {
      exigir(id)
      const limpo = String(nome ?? '').trim()
      if (limpo) banco.prepare('UPDATE referencias SET nome = ?, atualizada_em = ? WHERE id = ?').run(limpo, agora(), id)
      return obter(id)!
    },

    excluir(id) {
      banco.prepare('DELETE FROM referencias WHERE id = ?').run(id)
    },
  }
}
