// narracao-primeiro · 4.4 · D4 · Linha do tempo no banco: lê cenas, palavras, assinaturas e arquivos do
// workspace, monta (funções puras), reaplica os ajustes do usuário e grava em `linhas_do_tempo`.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import {
  esquema_ajustes_linha_do_tempo,
  esquema_linha_do_tempo,
  esquema_patch_linha_do_tempo,
  type AjustesLinhaDoTempo,
  type EstiloLegenda,
  type LinhaDoTempo,
  type PatchLinhaDoTempo,
  type RespostaLinhaDoTempo,
  VERSAO_LINHA_DO_TEMPO,
} from '../../compartilhado/contratos/linha_do_tempo'
import { MARCA_PADRAO, type MarcaCanal } from '../../compartilhado/contratos/canal'
import { ler_palavras_cena } from '../voz/palavras_cena'
import { texto_falado } from '../midia/assinatura_cena'
import { duracao_wav_s } from '../midia/duracao_clipe'
import { ErroOperacional } from '../nucleo/erros'
import type { FuncaoSondar } from '../nucleo/executar_ffmpeg'
import { pasta_cena, pasta_projeto } from '../nucleo/caminhos'
import type { Projeto } from '../projetos/projetos'
import { listar_cenas } from '../roteiro/enredo'
import { aplicar_ajustes, normalizar_patch, type AssinaturasVoz } from './ajustes_linha_do_tempo'
import { montar_linha_do_tempo, type CenaParaMontar } from './montar_linha_do_tempo'
import { pendencias_narracao } from './pendencias_narracao'

export interface ContextoLinhaDoTempo {
  banco: DatabaseSync
  workspace: string
  sondar: FuncaoSondar
}

// Estado de uma cena que, se mudar, deixa a linha do tempo desatualizada.
interface AssinaturaCena { voz: string; palavras: string; texto: string; audio: string; imagem: string; video: string }
interface Assinaturas { cenas: string[]; por_cena: Record<string, AssinaturaCena> }

interface Leitura {
  cenas: CenaParaMontar[]
  assinaturas: Assinaturas
  vozes: AssinaturasVoz
}

const hash = (v: string): string => createHash('sha256').update(v).digest('hex').slice(0, 16)

function marca_do_projeto(banco: DatabaseSync, projeto: Projeto): MarcaCanal {
  const l = projeto.canal_id
    ? (banco.prepare('SELECT marca FROM canais WHERE id = ?').get(projeto.canal_id) as { marca: string } | undefined)
    : undefined
  return { ...MARCA_PADRAO, ...(l ? (JSON.parse(l.marca) as Partial<MarcaCanal>) : {}) }
}

// Estilo padrão: fonte e cor de destaque da marca do canal (o override do episódio entra nos ajustes).
export function estilo_da_marca(marca: MarcaCanal): EstiloLegenda {
  return { fonte: marca.fonte_titulos, cor_texto: '#FFFFFF', cor_destaque: marca.cor_destaque, posicao: 'baixo', max_palavras: 4 }
}

function estado_arquivo(arquivo: string): string {
  if (!existsSync(arquivo)) return ''
  const s = statSync(arquivo)
  return `${s.size}:${Math.round(s.mtimeMs)}`
}

interface ExtrasCena { ordem: number; assinatura_voz: string | null; voz_palavras: string | null; voz_palavras_assinatura: string | null; assinatura_imagem: string | null; assinatura_video: string | null }

// Palavras e assinaturas ficam fora de `Cena` (usado pelo app todo): leitura própria por SQL.
function ler_extras(banco: DatabaseSync, projeto_id: string): Map<number, ExtrasCena> {
  return new Map(
    (banco
      .prepare('SELECT ordem, assinatura_voz, voz_palavras, voz_palavras_assinatura, assinatura_imagem, assinatura_video FROM cenas WHERE projeto_id = ?')
      .all(projeto_id) as unknown as ExtrasCena[]).map((l) => [l.ordem, l]),
  )
}

// Versão síncrona (só banco e arquivos, sem sondar): as assinaturas do estado atual das cenas e as chaves de voz.
export function assinaturas_atuais(banco: DatabaseSync, workspace: string, projeto: Projeto, ordens: number[]): { assinaturas: Assinaturas; vozes: AssinaturasVoz } {
  const por_ordem = new Map(listar_cenas(banco, projeto.id).map((c) => [c.ordem, c]))
  const extras = ler_extras(banco, projeto.id)
  const assinaturas: Assinaturas = { cenas: [], por_cena: {} }
  const vozes: AssinaturasVoz = {}
  for (const ordem of ordens) {
    const cena = por_ordem.get(ordem)
    if (!cena) continue
    const ex = extras.get(ordem)
    const dir = pasta_cena(workspace, projeto.alias, ordem)
    const wav = path.join(dir, 'audio.wav')
    const voz = ex?.assinatura_voz ?? 'sem-voz'
    // Chave do corte: voz + estado do audio.wav (tamanho:mtime), para o corte cair quando o áudio é regerado.
    vozes[cena.id] = `${voz}|${estado_arquivo(wav)}`
    assinaturas.cenas.push(cena.id)
    assinaturas.por_cena[cena.id] = {
      voz,
      palavras: ex?.voz_palavras_assinatura ?? '',
      texto: hash(texto_falado(cena).trim()),
      audio: estado_arquivo(wav),
      imagem: `${ex?.assinatura_imagem ?? ''}|${estado_arquivo(path.join(dir, 'imagem.png'))}`,
      video: `${ex?.assinatura_video ?? ''}|${estado_arquivo(path.join(dir, 'video.mp4'))}`,
    }
  }
  return { assinaturas, vozes }
}

// A linha gravada está desatualizada quando as assinaturas de agora diferem das da montagem.
export function linha_desatualizada(banco: DatabaseSync, workspace: string, projeto: Projeto, ordens: number[], assinaturas_json: string): boolean {
  return JSON.stringify(assinaturas_atuais(banco, workspace, projeto, ordens).assinaturas) !== JSON.stringify(JSON.parse(assinaturas_json))
}

// Síncrono, para quem calcula o "final desatualizado" sem sondar: false quando o episódio não tem linha gravada.
export function episodio_com_linha_desatualizada(banco: DatabaseSync, workspace: string, projeto: Projeto, episodio: number, ordens: number[]): boolean {
  const gravada = ler_gravada(banco, projeto.id, episodio)
  return gravada ? linha_desatualizada(banco, workspace, projeto, ordens, gravada.assinaturas) : false
}

async function ler_estado(ctx: ContextoLinhaDoTempo, projeto: Projeto, ordens: number[]): Promise<Leitura> {
  const por_ordem = new Map(listar_cenas(ctx.banco, projeto.id).map((c) => [c.ordem, c]))
  const extras = ler_extras(ctx.banco, projeto.id)
  const { assinaturas, vozes } = assinaturas_atuais(ctx.banco, ctx.workspace, projeto, ordens)
  const cenas: CenaParaMontar[] = []
  for (const ordem of ordens) {
    const cena = por_ordem.get(ordem)
    if (!cena) continue
    const ex = extras.get(ordem)
    const dir = pasta_cena(ctx.workspace, projeto.alias, ordem)
    const rel = (arquivo: string): string => `cena_${ordem}/${arquivo}`
    const falado = texto_falado(cena).trim()
    const wav = path.join(dir, 'audio.wav')
    const duracao_audio = existsSync(wav) ? duracao_wav_s(readFileSync(wav).subarray(0, 64 * 1024)) : null
    const palavras = ler_palavras_cena(ex?.voz_palavras ?? null, ex?.voz_palavras_assinatura ?? null, ex?.assinatura_voz ?? null)
    const tem_imagem = existsSync(path.join(dir, 'imagem.png'))
    // Vídeo de movimento por IA: só no modo `movimento` (no Ken Burns a composição anima a imagem).
    let video: CenaParaMontar['video'] = null
    const arquivo_video = path.join(dir, 'video.mp4')
    if (projeto.modo_video === 'movimento' && existsSync(arquivo_video)) {
      const d = await ctx.sondar(arquivo_video).catch(() => null)
      if (d !== null && Number.isFinite(d) && d > 0) video = { arquivo: rel('video.mp4'), duracao_s: d }
    }
    cenas.push({
      cena_id: cena.id,
      numero: ordem,
      texto_falado: falado === '' ? null : falado,
      audio: duracao_audio !== null ? { arquivo: rel('audio.wav'), duracao_s: duracao_audio, palavras } : null,
      imagem: tem_imagem ? rel('imagem.png') : null,
      video,
      seed: cena.seed,
    })
  }
  return { cenas, assinaturas, vozes }
}

function opcoes_de(ctx: ContextoLinhaDoTempo, projeto: Projeto): { duracao_cena_s: number; estilo_legenda: EstiloLegenda } {
  return { duracao_cena_s: projeto.duracao_cena_s, estilo_legenda: estilo_da_marca(marca_do_projeto(ctx.banco, projeto)) }
}

interface LinhaGravada { conteudo: string; ajustes: string; assinaturas: string; criada_em: number }

function ler_gravada(banco: DatabaseSync, projeto_id: string, episodio: number): LinhaGravada | null {
  return (banco.prepare('SELECT conteudo, ajustes, assinaturas, criada_em FROM linhas_do_tempo WHERE projeto_id = ? AND episodio = ?').get(projeto_id, episodio) as LinhaGravada | undefined) ?? null
}

function ajustes_gravados(gravada: LinhaGravada | null): AjustesLinhaDoTempo {
  return gravada ? (JSON.parse(gravada.ajustes) as AjustesLinhaDoTempo) : { cortes: [] }
}

// Monta com o estado atual + ajustes dados e grava. Pendências da narração (fala sem voz ou sem palavras)
// recusam a montagem com 422 e `problemas`, sem gravar nada.
function montar_com_ajustes(ctx: ContextoLinhaDoTempo, projeto: Projeto, episodio: number, leitura: Leitura, ajustes: AjustesLinhaDoTempo): RespostaLinhaDoTempo {
  const pendencias = pendencias_narracao(leitura.cenas)
  if (pendencias.length > 0) {
    throw new ErroOperacional(
      'A narração do episódio tem pendências.',
      'Gere a voz e o tempo das palavras das cenas listadas e monte a linha do tempo de novo.',
      422,
      { problemas: pendencias },
    )
  }
  const base = montar_linha_do_tempo(leitura.cenas, opcoes_de(ctx, projeto))
  const aplicado = aplicar_ajustes(base, ajustes, leitura.vozes)
  const linha = esquema_linha_do_tempo.parse(aplicado.linha)
  const agora = Date.now()
  const anterior = ler_gravada(ctx.banco, projeto.id, episodio)
  ctx.banco
    .prepare(
      `INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (projeto_id, episodio) DO UPDATE SET versao = excluded.versao, conteudo = excluded.conteudo,
         ajustes = excluded.ajustes, assinaturas = excluded.assinaturas, atualizada_em = excluded.atualizada_em`,
    )
    .run(projeto.id, episodio, VERSAO_LINHA_DO_TEMPO, JSON.stringify(linha), JSON.stringify(aplicado.ajustes), JSON.stringify(leitura.assinaturas), anterior?.criada_em ?? agora, agora)
  return { linha_do_tempo: linha, ajustes: aplicado.ajustes, desatualizada: false, pendencias: [] }
}

// POST: monta com o estado atual, reaplica os ajustes guardados (os de cenas cuja voz mudou caem) e grava.
export async function montar_e_gravar(ctx: ContextoLinhaDoTempo, projeto: Projeto, episodio: number, ordens: number[]): Promise<RespostaLinhaDoTempo> {
  const leitura = await ler_estado(ctx, projeto, ordens)
  return montar_com_ajustes(ctx, projeto, episodio, leitura, ajustes_gravados(ler_gravada(ctx.banco, projeto.id, episodio)))
}

// GET: a linha guardada, `desatualizada` (estado atual ≠ assinaturas da montagem) e as pendências de agora.
export async function ler_linha_do_tempo(ctx: ContextoLinhaDoTempo, projeto: Projeto, episodio: number, ordens: number[]): Promise<RespostaLinhaDoTempo | null> {
  const gravada = ler_gravada(ctx.banco, projeto.id, episodio)
  if (!gravada) return null
  const leitura = await ler_estado(ctx, projeto, ordens)
  return {
    linha_do_tempo: JSON.parse(gravada.conteudo) as LinhaDoTempo,
    ajustes: ajustes_gravados(gravada),
    desatualizada: linha_desatualizada(ctx.banco, ctx.workspace, projeto, ordens, gravada.assinaturas),
    pendencias: pendencias_narracao(leitura.cenas),
  }
}

// PATCH: valida (422 em pt-BR), junta aos ajustes guardados, remonta com o estado atual e grava.
export async function ajustar_linha_do_tempo(ctx: ContextoLinhaDoTempo, projeto: Projeto, episodio: number, ordens: number[], corpo: unknown): Promise<RespostaLinhaDoTempo> {
  const gravada = ler_gravada(ctx.banco, projeto.id, episodio)
  if (!gravada) throw new ErroOperacional('Este episódio ainda não tem linha do tempo.', 'Monte a linha do tempo antes de ajustar.', 404)
  const valido = esquema_patch_linha_do_tempo.safeParse(corpo)
  if (!valido.success) {
    throw new ErroOperacional(valido.error.issues[0]?.message ?? 'Ajuste inválido.', 'O corte só pode mover até 1,5 s para antes ou depois.', 422)
  }
  const patch: PatchLinhaDoTempo = valido.data
  const leitura = await ler_estado(ctx, projeto, ordens)
  let novos: AjustesLinhaDoTempo
  try {
    novos = normalizar_patch(ajustes_gravados(gravada), patch, leitura.vozes)
  } catch (e) {
    throw new ErroOperacional(e instanceof Error ? e.message : 'Ajuste inválido.', 'Use cenas deste episódio.', 422)
  }
  if (novos.estilo_legenda && !esquema_ajustes_linha_do_tempo.safeParse(novos).success) {
    throw new ErroOperacional('O estilo da legenda é inválido.', 'Confira fonte, cores, posição e máximo de palavras.', 422)
  }
  return montar_com_ajustes(ctx, projeto, episodio, leitura, novos)
}
