// vozes-gratis · 2.2 · D3 · Vozes próprias do VoxCPM2 (spec voz-local-voxcpm: "Vozes próprias" e
// "Autorização e exclusão"). Repositório da tabela `vozes_locais` (migration 036) com dependências
// injetáveis: o ffprobe mede a referência e o ffmpeg a converte para WAV mono de 24 kHz em
// `<workspace>/vozes/<id>.wav`. No banco o caminho fica relativo ao workspace.
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { VOZES_PADRAO, e_voz_padrao, id_voz_padrao, type IdiomaVozPadrao, type VozPadrao } from '../../compartilhado/contratos/vozes_padrao'
import type { UsoVozApi } from '../../compartilhado/contratos/vozes_locais'
import { ErroOperacional } from '../nucleo/erros'
import type { ExecutarFfmpeg, FuncaoSondar } from '../nucleo/executar_ffmpeg'
import { criar_semeador_vozes_padrao, type AvisoVozesPadrao, type NovaVozPadrao } from './semear_vozes_padrao'

// vozes-ampliadas · 2.2: a semeadura mora em `semear_vozes_padrao.ts`; as constantes seguem exportadas daqui.
export { CHAVE_AVISO_VOZES_PADRAO, CHAVE_VOZES_PADRAO_SEMEADAS, type AvisoVozesPadrao } from './semear_vozes_padrao'

export type TipoVozLocal = 'desenhada' | 'clonada'
export type GeneroVoz = 'feminino' | 'masculino'
export type FaixaEtariaVoz = 'crianca' | 'adulto' | 'idoso'

export const PREFIXO_VOXCPM = 'voxcpm/'
export const REFERENCIA_MIN_S = 5
export const REFERENCIA_MAX_S = 30
export const TEXTO_AUTORIZACAO = 'Tenho autorização para usar esta voz'

export interface VozLocal {
  id: string
  voz_id: string // `voxcpm/<id>`, como aparece no catálogo e em voz_narrador/personagens.voz
  nome: string
  tipo: TipoVozLocal
  descricao: string | null
  semente: number | null
  arquivo_referencia: string | null // caminho absoluto, resolvido a partir do workspace
  transcricao_referencia: string | null
  genero: GeneroVoz | null
  faixa_etaria: FaixaEtariaVoz | null
  autorizacao_em: number | null
  criada_em: number
  // vozes-ampliadas · 2.1 (D5): idioma do conjunto (voz padrão) ou nulo (voz do usuário, vale para os dois);
  // origem da clonada padrão (fonte, licença e link da ficha do pacote).
  idioma: IdiomaVozPadrao | null
  fonte: string | null
  licenca: string | null
  link_fonte: string | null
  // vozes-automaticas · 1.3 (D8): série dona (nulo = voz geral) e medidas da voz (JSON do MFCC, nulo até medir).
  projeto_id: string | null
  medidas: string | null
  padrao: boolean // id `padrao-<chave>` (design D1)
}

interface Comuns {
  nome: string
  genero?: GeneroVoz | null
  faixa_etaria?: FaixaEtariaVoz | null
}

export interface DadosVozDesenhada extends Comuns {
  descricao: string
  semente: number
  // vozes-automaticas · 1.3: voz gerada para uma série (série dona e idioma do canal dela).
  projeto_id?: string | null
  idioma?: IdiomaVozPadrao | null
}

export interface DadosVozClonada extends Comuns {
  arquivo_origem: string // áudio enviado (qualquer formato que o ffmpeg leia)
  transcricao?: string | null
  autorizacao: boolean // a confirmação "Tenho autorização para usar esta voz"
}

export interface DepsVozesLocais {
  banco: DatabaseSync
  workspace: string
  ffprobe: FuncaoSondar
  ffmpeg: ExecutarFfmpeg
  agora?: () => number
  gerar_id?: () => string
  vozes_padrao?: readonly VozPadrao[] // padrão: VOZES_PADRAO (testes injetam versões da lista)
  dir_vozes_padrao?: string // pacote das amostras das clonadas padrão (`config.dir_vozes_padrao`)
  avisar?: (mensagem: string) => void // padrão: console.warn (amostra ausente no pacote)
}

export type UsoVoz = UsoVozApi

export interface VozesLocais {
  listar(): VozLocal[]
  obter(id: string): VozLocal | null
  criar_desenhada(dados: DadosVozDesenhada): VozLocal
  clonar(dados: DadosVozClonada): Promise<VozLocal>
  excluir(id: string): void
  // apagar-serie · 2.1 (D8): onde a voz (`voxcpm/<id>`) é usada, com canal e série.
  usos(voz_id: string): UsoVoz[]
  // renomear-voz · 1.2 · Troca só o nome (id, tipo, descrição, semente, gênero e faixa ficam).
  renomear(id: string, nome: string): VozLocal
  // vozes-padrao: cadastra as chaves ainda não semeadas neste workspace e devolve as inseridas.
  semear_padrao(): VozLocal[]
  // Recria as vozes padrão que faltam (mesmo id, descrição e semente) e devolve as recriadas.
  restaurar_padrao(): VozLocal[]
  faltam_padrao(): number
  aviso_padrao(): AvisoVozesPadrao | null
  marcar_aviso_padrao_visto(): void
}

interface Linha {
  id: string
  nome: string
  tipo: TipoVozLocal
  descricao: string | null
  semente: number | bigint | null
  arquivo_referencia: string | null
  transcricao_referencia: string | null
  genero: GeneroVoz | null
  faixa_etaria: FaixaEtariaVoz | null
  autorizacao_em: number | bigint | null
  criada_em: number | bigint
  idioma: IdiomaVozPadrao | null
  fonte: string | null
  licenca: string | null
  link_fonte: string | null
  projeto_id?: string | null
  medidas?: string | null
}

const num = (v: number | bigint | null): number | null => (v === null ? null : Number(v))

function invalido(mensagem: string, sugestao: string): ErroOperacional {
  return new ErroOperacional(mensagem, sugestao, 400)
}

function validar_nome(bruto: unknown): string {
  const nome = String(bruto ?? '').trim()
  if (!nome) throw invalido('Informe o nome da voz.', 'Dê um nome para reconhecer a voz no seletor.')
  return nome
}

function validar_comuns(dados: Comuns): { nome: string; genero: GeneroVoz | null; faixa: FaixaEtariaVoz | null } {
  const nome = validar_nome(dados.nome)
  const genero = dados.genero ?? null
  if (genero !== null && genero !== 'feminino' && genero !== 'masculino') {
    throw invalido('Gênero da voz inválido.', 'Use "feminino" ou "masculino", ou deixe em branco.')
  }
  const faixa = dados.faixa_etaria ?? null
  if (faixa !== null && !['crianca', 'adulto', 'idoso'].includes(faixa)) {
    throw invalido('Faixa etária da voz inválida.', 'Use "crianca", "adulto" ou "idoso", ou deixe em branco.')
  }
  return { nome, genero, faixa }
}

// vozes-padrao · 2.2 · D5 · Banco do elenco automático (spec personagens — "Voz automática do
// personagem pelo VoxCPM2"): id qualificado, gênero e faixa lidos direto da tabela, mesmo com o
// motor desligado (não depende do workspace nem do motor). Ordem: as padrão na ordem da lista,
// depois as do usuário por data e nome. vozes-ampliadas · D7: com `idioma`, só as desse idioma ou sem idioma.
// vozes-automaticas · 1.3 (D8): só as vozes gerais e as da série `projeto_id` (sem ela, só as gerais).
export function vozes_do_elenco(
  banco: DatabaseSync,
  idioma?: IdiomaVozPadrao,
  projeto_id?: string,
): { id: string; genero: GeneroVoz | null; faixa_etaria: FaixaEtariaVoz | null }[] {
  const ordem = new Map(VOZES_PADRAO.map((v, i) => [id_voz_padrao(v.chave), i]))
  const linhas = banco
    .prepare(`SELECT id, genero, faixa_etaria FROM vozes_locais
      WHERE (? IS NULL OR idioma IS NULL OR idioma = ?) AND (projeto_id IS NULL OR projeto_id = ?)
      ORDER BY criada_em, nome`)
    .all(idioma ?? null, idioma ?? null, projeto_id ?? null) as unknown as { id: string; genero: GeneroVoz | null; faixa_etaria: FaixaEtariaVoz | null }[]
  return linhas
    .map((l, i) => ({ l, i, o: ordem.get(l.id) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.o - b.o || a.i - b.i)
    .map(({ l }) => ({ id: PREFIXO_VOXCPM + l.id, genero: l.genero ?? null, faixa_etaria: l.faixa_etaria ?? null }))
}

export function criar_vozes_locais(deps: DepsVozesLocais): VozesLocais {
  const { banco, workspace, ffprobe, ffmpeg } = deps
  const agora = deps.agora ?? Date.now
  const gerar_id = deps.gerar_id ?? randomUUID
  const lista_padrao = deps.vozes_padrao ?? VOZES_PADRAO
  const ordem_padrao = new Map(lista_padrao.map((v, i) => [id_voz_padrao(v.chave), i]))

  const para_voz = (l: Linha): VozLocal => ({
    id: l.id,
    voz_id: PREFIXO_VOXCPM + l.id,
    nome: l.nome,
    tipo: l.tipo,
    descricao: l.descricao,
    semente: num(l.semente),
    arquivo_referencia: l.arquivo_referencia === null ? null : path.join(workspace, l.arquivo_referencia),
    transcricao_referencia: l.transcricao_referencia,
    genero: l.genero,
    faixa_etaria: l.faixa_etaria,
    autorizacao_em: num(l.autorizacao_em),
    criada_em: Number(l.criada_em),
    idioma: l.idioma ?? null,
    fonte: l.fonte ?? null,
    licenca: l.licenca ?? null,
    link_fonte: l.link_fonte ?? null,
    projeto_id: l.projeto_id ?? null,
    medidas: l.medidas ?? null,
    padrao: e_voz_padrao(l.id),
  })

  const obter = (id: string): VozLocal | null => {
    const linha = banco.prepare('SELECT * FROM vozes_locais WHERE id = ?').get(id) as Linha | undefined
    return linha ? para_voz(linha) : null
  }

  const inserir = (l: Linha): VozLocal => {
    banco
      .prepare(
        `INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, arquivo_referencia, transcricao_referencia,
           genero, faixa_etaria, autorizacao_em, criada_em, idioma, fonte, licenca, link_fonte, projeto_id, medidas)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(l.id, l.nome, l.tipo, l.descricao, l.semente, l.arquivo_referencia, l.transcricao_referencia,
        l.genero, l.faixa_etaria, l.autorizacao_em, l.criada_em, l.idioma, l.fonte, l.licenca, l.link_fonte,
        l.projeto_id ?? null, l.medidas ?? null)
    return obter(l.id)!
  }

  // Onde a voz é usada, em qualquer série de qualquer canal: narrador e vozes de personagens.
  const usos = (voz_id: string): UsoVoz[] => {
    const narrador = banco
      .prepare(
        `SELECT cn.nome AS canal, p.titulo AS serie FROM projetos p LEFT JOIN canais cn ON cn.id = p.canal_id
         WHERE p.voz_narrador = ? ORDER BY cn.nome, p.titulo`,
      )
      .all(voz_id) as { canal: string | null; serie: string }[]
    const personagens = banco
      .prepare(
        `SELECT cn.nome AS canal, p.titulo AS serie, c.nome AS nome
         FROM personagens c JOIN projetos p ON p.id = c.projeto_id LEFT JOIN canais cn ON cn.id = p.canal_id
         WHERE c.voz = ? ORDER BY cn.nome, p.titulo, c.nome`,
      )
      .all(voz_id) as { canal: string | null; serie: string; nome: string }[]
    return [
      ...narrador.map((u) => ({ canal: u.canal ?? null, serie: u.serie, onde: 'narrador' })),
      ...personagens.map((u) => ({ canal: u.canal ?? null, serie: u.serie, onde: `personagem ${u.nome}` })),
    ]
  }

  // renomear-voz · 1.1 · Nome único: compara em JS (o lower do SQLite não trata acentos),
  // sem diferenciar maiúsculas nem espaços das pontas.
  const chave_nome = (nome: string): string => nome.trim().toLocaleLowerCase('pt-BR')

  const nome_ocupado = (nome: string, id_ignorado?: string): boolean => {
    const alvo = chave_nome(nome)
    const linhas = banco.prepare('SELECT id, nome FROM vozes_locais').all() as { id: string; nome: string }[]
    return linhas.some((l) => l.id !== id_ignorado && chave_nome(l.nome) === alvo)
  }

  const assegurar_nome_livre = (nome: string, id_ignorado?: string): void => {
    if (nome_ocupado(nome, id_ignorado)) {
      throw new ErroOperacional(`Já existe uma voz chamada ${nome.trim()}.`, 'Escolha outro nome para a voz.', 409)
    }
  }

  // Semear e restaurar nunca falham por nome ocupado: "<nome> (padrão)", "(padrão 2)", ...
  const nome_livre_padrao = (nome: string, id: string): string => {
    if (!nome_ocupado(nome, id)) return nome
    for (let n = 1; ; n++) {
      const candidato = n === 1 ? `${nome} (padrão)` : `${nome} (padrão ${n})`
      if (!nome_ocupado(candidato, id)) return candidato
    }
  }

  const semeador = criar_semeador_vozes_padrao<VozLocal>({
    banco, workspace, lista: lista_padrao, dir_vozes_padrao: deps.dir_vozes_padrao, agora,
    avisar: deps.avisar ?? ((m) => console.warn(m)),
    existe: (id) => obter(id) !== null,
    nome_livre: nome_livre_padrao,
    inserir: (v: NovaVozPadrao) => inserir(v),
  })

  return {
    // Padrão primeiro, na ordem da lista; depois as do usuário por data e nome (spec telas-projeto).
    listar: () =>
      (banco.prepare('SELECT * FROM vozes_locais ORDER BY criada_em, nome').all() as unknown as Linha[])
        .map(para_voz)
        .map((v, i) => ({ v, i, o: ordem_padrao.get(v.id) ?? Number.MAX_SAFE_INTEGER }))
        .sort((a, b) => a.o - b.o || a.i - b.i)
        .map((x) => x.v),

    semear_padrao: () => semeador.semear(),
    restaurar_padrao: () => semeador.restaurar(),
    faltam_padrao: () => semeador.faltam(),
    aviso_padrao: () => semeador.aviso(),
    marcar_aviso_padrao_visto: () => semeador.marcar_aviso_visto(),

    obter,

    criar_desenhada(dados) {
      const { nome, genero, faixa } = validar_comuns(dados)
      assegurar_nome_livre(nome)
      const descricao = String(dados.descricao ?? '').trim()
      if (!descricao) throw invalido('Descreva a voz desenhada.', 'Escreva como a voz soa (timbre, ritmo, idade).')
      if (!Number.isSafeInteger(dados.semente) || dados.semente < 0) {
        throw invalido('Semente inválida.', 'A semente é um número inteiro, zero ou positivo.')
      }
      return inserir({
        id: gerar_id(), nome, tipo: 'desenhada', descricao, semente: dados.semente,
        arquivo_referencia: null, transcricao_referencia: null, genero, faixa_etaria: faixa,
        autorizacao_em: null, criada_em: agora(), idioma: dados.idioma ?? null, fonte: null, licenca: null, link_fonte: null,
        projeto_id: dados.projeto_id ?? null, medidas: null,
      })
    },

    async clonar(dados) {
      const { nome, genero, faixa } = validar_comuns(dados)
      assegurar_nome_livre(nome)
      if (dados.autorizacao !== true) {
        throw invalido(
          `Confirme "${TEXTO_AUTORIZACAO}" para clonar a voz.`,
          'Só clone vozes de quem autorizou o uso.',
        )
      }
      const duracao = await ffprobe(dados.arquivo_origem)
      if (duracao === null) {
        throw invalido('Não foi possível medir a duração do áudio de referência.', 'Envie um arquivo de áudio válido.')
      }
      if (duracao < REFERENCIA_MIN_S || duracao > REFERENCIA_MAX_S) {
        throw invalido(
          `O áudio de referência deve ter de ${REFERENCIA_MIN_S} a ${REFERENCIA_MAX_S} segundos (tem ${duracao.toFixed(1)} s).`,
          'Corte o áudio para um trecho limpo de 5 a 30 segundos.',
        )
      }
      const id = gerar_id()
      const relativo = path.join('vozes', `${id}.wav`)
      const destino = path.join(workspace, relativo)
      mkdirSync(path.dirname(destino), { recursive: true })
      try {
        await ffmpeg(['-y', '-i', dados.arquivo_origem, '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', destino], {})
        const transcricao = String(dados.transcricao ?? '').trim() || null
        const momento = agora()
        return inserir({
          id, nome, tipo: 'clonada', descricao: null, semente: null, arquivo_referencia: relativo,
          transcricao_referencia: transcricao, genero, faixa_etaria: faixa, autorizacao_em: momento, criada_em: momento,
          idioma: null, fonte: null, licenca: null, link_fonte: null,
        })
      } catch (erro) {
        rmSync(destino, { force: true })
        throw erro
      }
    },

    // Ordem: nome vazio (400), voz inexistente (404), nome de outra voz (409).
    renomear(id, nome_bruto) {
      const nome = validar_nome(nome_bruto)
      if (!obter(id)) throw new ErroOperacional('Voz não encontrada.', 'Atualize a lista de vozes.', 404)
      assegurar_nome_livre(nome, id)
      banco.prepare('UPDATE vozes_locais SET nome = ? WHERE id = ?').run(nome, id)
      return obter(id)!
    },

    usos,

    excluir(id) {
      const voz = obter(id)
      if (!voz) throw new ErroOperacional('Voz não encontrada.', 'Atualize a lista de vozes.', 404)
      const lista = usos(voz.voz_id)
      if (lista.length > 0) {
        const onde = lista.map((u) => `${u.canal ? `${u.canal} › ` : ''}${u.serie} (${u.onde})`)
        throw new ErroOperacional(
          `A voz "${voz.nome}" está em uso em ${onde.join('; ')}.`,
          'Troque a voz nessas séries antes de apagá-la.',
          409,
          { usos: lista },
        )
      }
      banco.prepare('DELETE FROM vozes_locais WHERE id = ?').run(id)
      if (voz.arquivo_referencia) rmSync(voz.arquivo_referencia, { force: true })
    },
  }
}
