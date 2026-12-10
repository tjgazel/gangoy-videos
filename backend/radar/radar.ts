// descobrir-canais · 1.3 · Repositório do radar (spec radar-nichos: "Temas cadastrados" e "Ranking
// por idioma"). Tabelas `temas`, `buscas` e `candidatos` (001_esquema.sql). A validação do corpo é
// do zod nas rotas; aqui ficam as regras que dependem do banco (nome único, canal existente) e a
// regra do candidato: a busca nova atualiza os números, guarda a `anterior` e mantém o estado.
import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import type {
  AnteriorCandidato,
  Busca,
  Candidato,
  CustoBusca,
  EstadoBusca,
  EstadoCandidato,
  FonteBusca,
  IdiomaRadar,
  Parecer,
  Tema,
  TemaEntrada,
  TermosTema,
  Triagem,
  VideoAmostra,
} from '../../compartilhado/contratos/radar'
import { nome_chave } from '../canais/canais'
import { ErroOperacional } from '../nucleo/erros'
import { pasta_radar_tema } from '../nucleo/caminhos'

export interface DepsRadar {
  banco: DatabaseSync
  resolver_workspace: () => string
  agora?: () => number
  gerar_id?: () => string
}

// O que a coleta sabe de um canal; estado, triagem e referência não passam por aqui.
export interface DadosCandidato {
  canal_yt_id: string
  nome: string
  url: string
  idioma: IdiomaRadar
  pais: string | null
  inscritos: number | null
  views_total: number | null
  num_videos: number | null
  criado_no_youtube: string | null
  amostra: VideoAmostra[]
  nota: number | null
  componentes: Record<string, number> | null
  parcial: boolean
}

export interface DadosNovaBusca {
  termos: TermosTema
  fonte: FonteBusca
  custo_estimado: CustoBusca | null
}

export interface ConclusaoBusca {
  estado: Extract<EstadoBusca, 'concluida' | 'erro'>
  erro?: string | null
  custo_real: CustoBusca | null
  painel: unknown | null
}

export interface Radar {
  listar_temas(): Tema[]
  obter_tema(id: string): Tema | null
  criar_tema(dados: TemaEntrada): Tema
  editar_tema(id: string, dados: TemaEntrada): Tema
  apagar_tema(id: string): void
  criar_busca(tema_id: string, dados: DadosNovaBusca): Busca
  concluir_busca(id: string, conclusao: ConclusaoBusca): Busca
  obter_busca(id: string): Busca | null
  // Troca só o painel (recalculado depois da triagem); estado, custo e `concluida_em` ficam.
  gravar_painel(busca_id: string, painel: unknown): Busca
  gravar_parecer(busca_id: string, parecer: Parecer): Busca
  listar_buscas(tema_id: string): Busca[]
  gravar_candidato(tema_id: string, busca_id: string, dados: DadosCandidato): Candidato
  obter_candidato(id: string): Candidato | null
  listar_candidatos(tema_id: string): Candidato[]
  definir_estado_candidato(id: string, estado: EstadoCandidato): Candidato
  gravar_triagem(id: string, triagem: Triagem): Candidato
  // Estudo do candidato: guarda a referência e passa o estado para `referencia` (só este caminho dá esse estado).
  vincular_referencia(id: string, referencia_id: string): Candidato
}

interface LinhaTema {
  id: string
  nome: string
  idiomas: string
  palavras_chave: string
  exclusoes: string
  termos: string
  canal_id: string | null
  criado_em: number | bigint
  atualizado_em: number | bigint
}

interface LinhaBusca {
  id: string
  tema_id: string
  termos: string
  fonte: FonteBusca
  estado: EstadoBusca
  erro: string | null
  custo_estimado: string | null
  custo_real: string | null
  painel: string | null
  parecer: string | null
  criada_em: number | bigint
  concluida_em: number | bigint | null
}

interface LinhaCandidato {
  id: string
  tema_id: string
  canal_yt_id: string
  nome: string
  url: string
  idioma: IdiomaRadar
  pais: string | null
  inscritos: number | bigint | null
  views_total: number | bigint | null
  num_videos: number | bigint | null
  criado_no_youtube: string | null
  amostra: string
  nota: number | null
  componentes: string | null
  anterior: string | null
  parcial: number | bigint
  triagem: string | null
  estado: EstadoCandidato
  referencia_id: string | null
  busca_id: string | null
  criado_em: number | bigint
  atualizado_em: number | bigint
}

const numero_ou_nulo = (v: number | bigint | null): number | null => (v === null ? null : Number(v))
const json_ou_nulo = <T>(v: string | null): T | null => (v === null ? null : (JSON.parse(v) as T))

function nao_encontrado(o: string): ErroOperacional {
  return new ErroOperacional(`${o} não encontrado.`, 'Atualize a lista do radar.', 404)
}

export function criar_radar(deps: DepsRadar): Radar {
  const { banco } = deps
  const agora = deps.agora ?? Date.now
  const gerar_id = deps.gerar_id ?? randomUUID

  const para_tema = (l: LinhaTema): Tema => ({
    id: l.id,
    nome: l.nome,
    idiomas: JSON.parse(l.idiomas) as IdiomaRadar[],
    palavras_chave: JSON.parse(l.palavras_chave) as string[],
    exclusoes: JSON.parse(l.exclusoes) as string[],
    termos: JSON.parse(l.termos) as TermosTema,
    canal_id: l.canal_id,
    criado_em: Number(l.criado_em),
    atualizado_em: Number(l.atualizado_em),
  })

  const para_busca = (l: LinhaBusca): Busca => ({
    id: l.id,
    tema_id: l.tema_id,
    termos: JSON.parse(l.termos) as TermosTema,
    fonte: l.fonte,
    estado: l.estado,
    erro: l.erro,
    custo_estimado: json_ou_nulo<CustoBusca>(l.custo_estimado),
    custo_real: json_ou_nulo<CustoBusca>(l.custo_real),
    painel: json_ou_nulo<unknown>(l.painel),
    parecer: json_ou_nulo<Parecer>(l.parecer),
    criada_em: Number(l.criada_em),
    concluida_em: numero_ou_nulo(l.concluida_em),
  })

  const para_candidato = (l: LinhaCandidato): Candidato => ({
    id: l.id,
    tema_id: l.tema_id,
    canal_yt_id: l.canal_yt_id,
    nome: l.nome,
    url: l.url,
    idioma: l.idioma,
    pais: l.pais,
    inscritos: numero_ou_nulo(l.inscritos),
    views_total: numero_ou_nulo(l.views_total),
    num_videos: numero_ou_nulo(l.num_videos),
    criado_no_youtube: l.criado_no_youtube,
    amostra: JSON.parse(l.amostra) as VideoAmostra[],
    nota: l.nota,
    componentes: json_ou_nulo<Record<string, number>>(l.componentes),
    anterior: json_ou_nulo<AnteriorCandidato>(l.anterior),
    parcial: Number(l.parcial) === 1,
    triagem: json_ou_nulo<Triagem>(l.triagem),
    estado: l.estado,
    referencia_id: l.referencia_id,
    busca_id: l.busca_id,
    criado_em: Number(l.criado_em),
    atualizado_em: Number(l.atualizado_em),
  })

  const obter_tema = (id: string): Tema | null => {
    const l = banco.prepare('SELECT * FROM temas WHERE id = ?').get(id) as unknown as LinhaTema | undefined
    return l ? para_tema(l) : null
  }

  const exigir_tema = (id: string): Tema => {
    const t = obter_tema(id)
    if (!t) throw nao_encontrado('Tema')
    return t
  }

  const obter_busca = (id: string): Busca | null => {
    const l = banco.prepare('SELECT * FROM buscas WHERE id = ?').get(id) as unknown as LinhaBusca | undefined
    return l ? para_busca(l) : null
  }

  const obter_candidato = (id: string): Candidato | null => {
    const l = banco.prepare('SELECT * FROM candidatos WHERE id = ?').get(id) as unknown as LinhaCandidato | undefined
    return l ? para_candidato(l) : null
  }

  const exigir_candidato = (id: string): Candidato => {
    const c = obter_candidato(id)
    if (!c) throw nao_encontrado('Candidato')
    return c
  }

  // Nome único sem diferenciar maiúsculas e acentos (mesma chave dos canais) e canal existente.
  function validar(dados: TemaEntrada, exceto_id: string | null): string {
    const chave = nome_chave(dados.nome)
    const repetido = banco.prepare('SELECT id FROM temas WHERE nome_chave = ? AND id IS NOT ?').get(chave, exceto_id)
    if (repetido) throw new ErroOperacional(`Já existe um tema chamado "${dados.nome.trim()}".`, 'Escolha outro nome para o tema.', 409)
    if (dados.canal_id && !banco.prepare('SELECT 1 FROM canais WHERE id = ?').get(dados.canal_id)) {
      throw new ErroOperacional('O canal escolhido não existe.', 'Escolha um canal da lista ou deixe em branco.', 400)
    }
    return chave
  }

  return {
    listar_temas: () =>
      (banco.prepare('SELECT * FROM temas ORDER BY criado_em DESC, rowid DESC').all() as unknown as LinhaTema[]).map(para_tema),

    obter_tema,

    criar_tema(dados) {
      const chave = validar(dados, null)
      const id = gerar_id()
      const t = agora()
      banco
        .prepare(`INSERT INTO temas (id, nome, nome_chave, idiomas, palavras_chave, exclusoes, termos, canal_id, criado_em, atualizado_em)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, dados.nome.trim(), chave, JSON.stringify(dados.idiomas), JSON.stringify(dados.palavras_chave),
          JSON.stringify(dados.exclusoes), JSON.stringify(dados.termos ?? {}), dados.canal_id ?? null, t, t)
      return exigir_tema(id)
    },

    // Termos e canal só mudam quando vêm no corpo; o resto é sempre substituído.
    editar_tema(id, dados) {
      const atual = exigir_tema(id)
      const chave = validar(dados, id)
      banco
        .prepare(`UPDATE temas SET nome = ?, nome_chave = ?, idiomas = ?, palavras_chave = ?, exclusoes = ?,
          termos = ?, canal_id = ?, atualizado_em = ? WHERE id = ?`)
        .run(dados.nome.trim(), chave, JSON.stringify(dados.idiomas), JSON.stringify(dados.palavras_chave),
          JSON.stringify(dados.exclusoes), JSON.stringify(dados.termos ?? atual.termos),
          dados.canal_id === undefined ? atual.canal_id : dados.canal_id, agora(), id)
      return exigir_tema(id)
    },

    // As buscas e os candidatos saem por CASCADE; as referências estudadas ficam.
    apagar_tema(id) {
      exigir_tema(id)
      banco.prepare('DELETE FROM temas WHERE id = ?').run(id)
      rmSync(pasta_radar_tema(deps.resolver_workspace(), id), { recursive: true, force: true })
    },

    criar_busca(tema_id, dados) {
      exigir_tema(tema_id)
      const id = gerar_id()
      banco
        .prepare(`INSERT INTO buscas (id, tema_id, termos, fonte, estado, custo_estimado, criada_em)
          VALUES (?, ?, ?, ?, 'pendente', ?, ?)`)
        .run(id, tema_id, JSON.stringify(dados.termos), dados.fonte,
          dados.custo_estimado === null ? null : JSON.stringify(dados.custo_estimado), agora())
      return obter_busca(id)!
    },

    concluir_busca(id, conclusao) {
      if (!obter_busca(id)) throw nao_encontrado('Busca')
      banco
        .prepare('UPDATE buscas SET estado = ?, erro = ?, custo_real = ?, painel = ?, concluida_em = ? WHERE id = ?')
        .run(conclusao.estado, conclusao.erro ?? null,
          conclusao.custo_real === null ? null : JSON.stringify(conclusao.custo_real),
          conclusao.painel === null ? null : JSON.stringify(conclusao.painel), agora(), id)
      return obter_busca(id)!
    },

    obter_busca,

    gravar_painel(busca_id, painel) {
      if (!obter_busca(busca_id)) throw nao_encontrado('Busca')
      banco.prepare('UPDATE buscas SET painel = ? WHERE id = ?').run(JSON.stringify(painel), busca_id)
      return obter_busca(busca_id)!
    },

    gravar_parecer(busca_id, parecer) {
      if (!obter_busca(busca_id)) throw nao_encontrado('Busca')
      banco.prepare('UPDATE buscas SET parecer = ? WHERE id = ?').run(JSON.stringify(parecer), busca_id)
      return obter_busca(busca_id)!
    },

    listar_buscas: (tema_id) =>
      (banco.prepare('SELECT * FROM buscas WHERE tema_id = ? ORDER BY criada_em DESC, rowid DESC').all(tema_id) as unknown as LinhaBusca[]).map(para_busca),

    // Upsert por (tema, canal do YouTube): o existente guarda nota, inscritos e busca anteriores
    // em `anterior` e mantém estado, triagem e referência (um `descartado` continua descartado).
    gravar_candidato(tema_id, busca_id, dados) {
      exigir_tema(tema_id)
      const t = agora()
      const existente = banco.prepare('SELECT * FROM candidatos WHERE tema_id = ? AND canal_yt_id = ?')
        .get(tema_id, dados.canal_yt_id) as unknown as LinhaCandidato | undefined
      const campos = [dados.nome, dados.url, dados.idioma, dados.pais, dados.inscritos, dados.views_total, dados.num_videos,
        dados.criado_no_youtube, JSON.stringify(dados.amostra), dados.nota,
        dados.componentes === null ? null : JSON.stringify(dados.componentes), dados.parcial ? 1 : 0, busca_id, t]
      if (existente) {
        const anterior: AnteriorCandidato = { nota: existente.nota, inscritos: numero_ou_nulo(existente.inscritos), busca_id: existente.busca_id }
        banco
          .prepare(`UPDATE candidatos SET nome = ?, url = ?, idioma = ?, pais = ?, inscritos = ?, views_total = ?, num_videos = ?,
            criado_no_youtube = ?, amostra = ?, nota = ?, componentes = ?, parcial = ?, busca_id = ?, atualizado_em = ?, anterior = ?
            WHERE id = ?`)
          .run(...campos, JSON.stringify(anterior), existente.id)
        return exigir_candidato(existente.id)
      }
      const id = gerar_id()
      banco
        .prepare(`INSERT INTO candidatos (nome, url, idioma, pais, inscritos, views_total, num_videos, criado_no_youtube, amostra,
            nota, componentes, parcial, busca_id, atualizado_em, id, tema_id, canal_yt_id, criado_em)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(...campos, id, tema_id, dados.canal_yt_id, t)
      return exigir_candidato(id)
    },

    obter_candidato,

    listar_candidatos: (tema_id) =>
      (banco.prepare('SELECT * FROM candidatos WHERE tema_id = ? ORDER BY parcial, nota IS NULL, nota DESC, rowid').all(tema_id) as unknown as LinhaCandidato[])
        .map(para_candidato),

    definir_estado_candidato(id, estado) {
      exigir_candidato(id)
      banco.prepare('UPDATE candidatos SET estado = ?, atualizado_em = ? WHERE id = ?').run(estado, agora(), id)
      return exigir_candidato(id)
    },

    vincular_referencia(id, referencia_id) {
      exigir_candidato(id)
      banco.prepare("UPDATE candidatos SET referencia_id = ?, estado = 'referencia', atualizado_em = ? WHERE id = ?").run(referencia_id, agora(), id)
      return exigir_candidato(id)
    },

    gravar_triagem(id, triagem) {
      exigir_candidato(id)
      banco.prepare('UPDATE candidatos SET triagem = ?, atualizado_em = ? WHERE id = ?').run(JSON.stringify(triagem), agora(), id)
      return exigir_candidato(id)
    },
  }
}
