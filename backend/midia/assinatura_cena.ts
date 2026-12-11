// episodio-editavel · 1.3 · Assinaturas das entradas de voz/imagem/vídeo de uma cena.
// Cada job grava, ao concluir, o sha256 das entradas que usou; depois o estado recalcula a
// assinatura ATUAL e compara (cena desatualizada = assinatura gravada diferente da atual).
// As funções puras abaixo são o único cálculo, usado pelos jobs e pelas leituras do banco.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { listar_cenas } from '../roteiro/enredo'
import { listar_personagens } from '../personagens/personagens'
import type { Projeto } from '../projetos/projetos'
import { prompt_da_cena } from './prompt_cena'
import { id_para_assinatura, voz_da_cena } from '../voz/voz'
import { limpar_rubrica } from '../voz/fala'
import { duracao_clipe } from './duracao_clipe'
import { faixa_duracao } from '../modelos/visuais'
import { pasta_cena } from '../nucleo/caminhos'

function hash(valor: unknown): string {
  return createHash('sha256').update(JSON.stringify(valor)).digest('hex')
}

// vozes-padrao · D6 · O id entra como está: um id antigo difere do id `voxcpm/...` novo,
// então a cena gravada com a voz antiga aparece desatualizada depois da troca.
export function assinatura_voz(texto_falado: string, voz: string): string {
  return hash([texto_falado, id_para_assinatura(voz)])
}

// referencias-visuais · 4.2 (D9) · Marca do motor de imagem: trocar o motor desatualiza as imagens do anterior.
export const MOTOR_IMAGEM = 'flux2_klein_4b'

// Referência usada pela imagem: assinatura da candidata aprovada e data da aprovação.
export interface ReferenciaAssinatura {
  assinatura: string
  aprovada_em: number
}

export interface EntradaAssinaturaImagem {
  positivo: string
  negativo: string
  seed: number | string
  // Referências usadas, na ordem das imagens enviadas (vazia/ausente = só texto).
  referencias?: readonly ReferenciaAssinatura[]
}

export function assinatura_imagem(e: EntradaAssinaturaImagem): string {
  const referencias = (e.referencias ?? []).map((r) => [r.assinatura, r.aprovada_em])
  return hash([e.positivo, e.negativo, String(e.seed), MOTOR_IMAGEM, referencias])
}

export interface EntradaAssinaturaVideo {
  assinatura_imagem: string | null
  duracao_s: number
  modo_video: string
  modelo_movimento: string
  // prompt_movimento (inglês) da cena: só entra no hash quando não vazio e o modo é `movimento`,
  // assim assinaturas já gravadas sem ele e o Ken Burns não mudam.
  prompt_movimento?: string | null
}

export function assinatura_video(e: EntradaAssinaturaVideo): string {
  const base: unknown[] = [e.assinatura_imagem ?? null, e.duracao_s, e.modo_video, e.modelo_movimento]
  const movimento = (e.prompt_movimento ?? '').trim()
  if (movimento !== '' && e.modo_video === 'movimento') base.push(movimento)
  return hash(base)
}

// Texto que o TTS fala: `texto_fala` sem rubrica; linha pré-F3 (NULL) cai na `descricao`.
export function texto_falado(cena: { texto_fala: string | null; descricao: string }): string {
  return cena.texto_fala == null ? cena.descricao : limpar_rubrica(cena.texto_fala)
}

// Assinatura atual da voz da cena; null quando a cena não tem fala (o job não sintetiza).
export function assinatura_voz_atual(banco: DatabaseSync, projeto: Projeto, ordem: number): string | null {
  const cena = listar_cenas(banco, projeto.id).find((c) => c.ordem === ordem)
  if (!cena) return null
  if ((cena.texto_fala ?? cena.descricao).trim() === '') return null
  // voz-exclusiva-personagem · 1.3 · Não lança: personagem sem voz assina com voz vazia ("sem voz"),
  // que difere de qualquer voz real e deixa a cena desatualizada até ele ganhar uma voz.
  const voz = voz_da_cena(
    { modo_voz: projeto.modo_voz, voz_narrador: projeto.voz_narrador },
    listar_personagens(banco, projeto.id).map((p) => ({ nome: p.nome, voz: p.voz })),
    { falante: cena.falante },
  ) ?? ''
  return assinatura_voz(texto_falado(cena), voz)
}

// Assinatura atual da imagem da cena: o prompt montado (positivo, negativo e seed), a marca do motor e as
// referências usadas. A imagem sai sempre do FLUX.2 klein do kit `imagem`, sem LoRA, então pesos não entram.
export function assinatura_imagem_atual(banco: DatabaseSync, projeto: Projeto, ordem: number): string {
  const montado = prompt_da_cena(banco, projeto, ordem)
  return assinatura_imagem({
    positivo: montado.positivo,
    negativo: montado.negativo,
    seed: montado.seed,
    referencias: montado.referencias.map((r) => ({ assinatura: r.assinatura, aprovada_em: r.aprovada_em })),
  })
}

// Modo/modelo que entram na assinatura do vídeo: o modelo de movimento só vale no modo `movimento`.
// kits-e-motores 2.3: o único motor é o Wan 14B, então um projeto ainda com `ltx` assina como `wan`
// (o job sempre grava `wan`; clipes antigos do LTX ficam desatualizados).
export function entrada_modo_video(modo: string, modelo_movimento: string): { modo_video: string; modelo_movimento: string } {
  const modelo = modelo_movimento === 'ltx' ? 'wan' : modelo_movimento
  return { modo_video: modo, modelo_movimento: modo === 'movimento' ? modelo : '' }
}

function prompt_movimento_da_cena(banco: DatabaseSync, projeto_id: string, ordem: number): string | null {
  const l = banco
    .prepare('SELECT prompt_movimento AS p FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto_id, ordem) as { p: string | null } | undefined
  return l?.p ?? null
}

function assinatura_imagem_gravada(banco: DatabaseSync, projeto_id: string, ordem: number): string | null {
  const l = banco
    .prepare('SELECT assinatura_imagem AS a FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto_id, ordem) as { a: string | null } | undefined
  return l?.a ?? null
}

// Grava `assinatura_video` da cena ao concluir o job de vídeo (usa a assinatura_imagem gravada agora).
export function gravar_assinatura_video(
  banco: DatabaseSync,
  projeto_id: string,
  ordem: number,
  e: { duracao_s: number; modo_video: string; modelo_movimento: string },
): void {
  const assinatura = assinatura_video({
    assinatura_imagem: assinatura_imagem_gravada(banco, projeto_id, ordem),
    duracao_s: e.duracao_s,
    ...entrada_modo_video(e.modo_video, e.modelo_movimento),
    prompt_movimento: prompt_movimento_da_cena(banco, projeto_id, ordem),
  })
  banco
    .prepare('UPDATE cenas SET assinatura_video = ? WHERE projeto_id = ? AND ordem = ?')
    .run(assinatura, projeto_id, ordem)
}

// Assinatura atual do vídeo: assinatura_imagem GRAVADA na cena (vídeo desatualiza quando a imagem é
// regerada depois), duração atual do clipe (mesmo cálculo do job: wav ou duração da cena) e modo/modelo.
export function assinatura_video_atual(
  banco: DatabaseSync,
  projeto: Projeto,
  ordem: number,
  workspace: string,
): string {
  const linha = banco
    .prepare('SELECT duracao_s FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto.id, ordem) as { duracao_s?: number | null } | undefined
  const wav = path.join(pasta_cena(workspace, projeto.alias, ordem), 'audio.wav')
  // visual-simples · D4: mesmo teto do job (12 s com Ken Burns, 6 s com movimento por IA).
  const duracao_s = duracao_clipe(
    existsSync(wav) ? wav : null,
    linha?.duracao_s ?? projeto.duracao_cena_s,
    faixa_duracao(projeto.modo_video).max,
  )
  return assinatura_video({
    assinatura_imagem: assinatura_imagem_gravada(banco, projeto.id, ordem),
    duracao_s,
    ...entrada_modo_video(projeto.modo_video, projeto.modelo_movimento),
    prompt_movimento: prompt_movimento_da_cena(banco, projeto.id, ordem),
  })
}
