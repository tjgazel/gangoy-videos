// vozes-automaticas · 3.3 · Manipulador `criar_voz_personagem` (design D4, D6, D7, D8): descreve a voz pela
// ficha, busca a variação aprovada, salva-a como voz desenhada da série e, conforme a `origem`, dá-a ao
// personagem. Motor, ffmpeg, checagem, chat e modelo são injetados; o `signal` vai a todos.
import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import type { ExecutarFfmpeg } from '../nucleo/executar_ffmpeg'
import { atualizar_voz_personagem, obter_personagem } from '../personagens/personagens'
import { obter_projeto } from '../projetos/projetos'
import type { FuncaoChatOllama } from '../roteiro/enredo'
import type { ChecagemVoz } from '../../compartilhado/contratos/checagem_voz'
import { buscar_variacao_voz } from './buscar_variacao_voz'
import type { PedidoChecagem } from './checagem_voz'
import { descrever_voz } from './descrever_voz'
import type { MotorVoxcpm } from './motor_voxcpm'
import { gravar_medidas_voz } from './medidas_voz'
import type { MedidorVoz } from './medidor_voz'
import { idioma_do_projeto } from './palavras_cena'
import { args_normalizar_voxcpm } from './provedor_voxcpm'
import type { VozesLocais } from './vozes_locais'

export interface DepsJobCriarVozPersonagem {
  banco: DatabaseSync
  /** Repositório de vozes do workspace do job (o workspace vem nos parâmetros). */
  vozes: (workspace: string) => VozesLocais
  motor: Pick<MotorVoxcpm, 'sintetizar'>
  /** Placa da voz, quando o job não traz `gpu`. */
  gpu_voz: () => string
  ffmpeg: ExecutarFfmpeg
  checar_audio: (pedido: PedidoChecagem, signal?: AbortSignal) => Promise<ChecagemVoz>
  chat: FuncaoChatOllama
  /** Modelo do sistema; pode lançar sem modelo (o job segue só com a descrição fixa). */
  modelo: () => string
  /** Mede o WAV aprovado para gravar as medidas da voz (a próxima voz da série é comparada sem sintetizar de novo). */
  medidor?: MedidorVoz
  agora?: () => number
}

export interface ParametrosCriarVozPersonagem {
  projeto_id: string
  personagem_id: string
  voz_anterior: string | null
  origem: 'automatico' | 'usuario'
  workspace: string
}

const SUGESTAO = 'Confira a série e o personagem e tente de novo.'

function ler_parametros(bruto: unknown): ParametrosCriarVozPersonagem {
  const d = bruto as Partial<ParametrosCriarVozPersonagem> | null
  if (!d || typeof d.projeto_id !== 'string' || typeof d.personagem_id !== 'string' || typeof d.workspace !== 'string') {
    throw new ErroOperacional('O job de voz não trouxe os dados do personagem.', SUGESTAO)
  }
  return { ...d, voz_anterior: d.voz_anterior ?? null, origem: d.origem === 'usuario' ? 'usuario' : 'automatico' } as ParametrosCriarVozPersonagem
}

const chave_nome = (n: string): string => n.trim().toLocaleLowerCase('pt-BR')

// Nome único (design D8): `<personagem> · <título da série>`, com sufixo numérico se já existir.
function nome_livre(vozes: VozesLocais, personagem: string, serie: string): string {
  const usados = new Set(vozes.listar().map((v) => chave_nome(v.nome)))
  const base = `${personagem} · ${serie}`
  let nome = base
  for (let n = 2; usados.has(chave_nome(nome)); n++) nome = `${base} ${n}`
  return nome
}

function modelo_seguro(deps: DepsJobCriarVozPersonagem): string {
  try { return deps.modelo() } catch { return '' }
}

export function criar_manipulador_criar_voz_personagem(deps: DepsJobCriarVozPersonagem): ManipuladorJob {
  return async ({ job, parametros, signal, reportar }) => {
    const { banco } = deps
    const { projeto_id, personagem_id, voz_anterior, origem, workspace } = ler_parametros(parametros)
    const projeto = obter_projeto(banco, projeto_id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto e tente de novo.')
    const personagem = obter_personagem(banco, projeto_id, personagem_id)
    if (!personagem) throw new ErroOperacional('Personagem não encontrado.', SUGESTAO)
    if (!personagem.genero) {
      throw new ErroOperacional(`${personagem.nome} está sem gênero.`, 'Informe o gênero do personagem para gerar a voz.')
    }
    const genero = personagem.genero
    const faixa_etaria = personagem.faixa_etaria ?? 'adulto'
    const idioma = idioma_do_projeto(banco, projeto.canal_id) === 'en' ? 'en' : 'pt'
    const vozes = deps.vozes(workspace)
    const agora = deps.agora ?? Date.now

    reportar(5, 'Descrevendo a voz')
    const descricao = await descrever_voz(deps.chat, modelo_seguro(deps), {
      nome: personagem.nome, genero, faixa_etaria,
      descricao_visual: personagem.descricao_visual, descricao_visual_en: personagem.descricao_visual_en,
    }, idioma, signal)

    const pasta = path.join(workspace, '.tmp', 'vozes_auto', job.id)
    mkdirSync(pasta, { recursive: true })
    try {
      const gpu = job.gpu ?? deps.gpu_voz()
      const resultado = await buscar_variacao_voz({
        sintetizar: async (p, sinal) => {
          const bruto = p.saida.replace(/\.wav$/, '.bruto.wav')
          await deps.motor.sintetizar({ texto: p.texto, descricao: p.descricao, semente: p.semente, saida: bruto }, gpu, sinal)
          await deps.ffmpeg(args_normalizar_voxcpm(bruto, p.saida), { signal: sinal })
        },
        checar: (p, sinal) => deps.checar_audio(p, sinal),
        reportar: (n, total) => reportar(10 + (85 * (n - 1)) / total, `Tentativa ${n} de ${total}`),
      }, { chave_semente: personagem_id, descricao, idioma, genero, faixa_etaria, projeto_id, pasta }, signal)
      signal.throwIfAborted()

      let resumo: string
      if (resultado.aprovada) {
        const voz = vozes.criar_desenhada({
          nome: nome_livre(vozes, personagem.nome, projeto.titulo), genero, faixa_etaria,
          descricao: resultado.aprovada.descricao, semente: resultado.aprovada.semente, projeto_id, idioma,
        })
        await gravar_medidas_da_aprovada(deps, voz.id, path.join(pasta, `tentativa_${resultado.aprovada.tentativa}.wav`), signal)
        const atual = obter_personagem(banco, projeto_id, personagem_id)
        const troca = origem === 'usuario' || (
          atual !== null && (atual.voz?.trim() || null) === (voz_anterior?.trim() || null) && !tem_fala_sintetizada(banco, projeto_id, personagem.nome)
        )
        if (troca) {
          atualizar_voz_personagem(banco, projeto_id, personagem_id, voz.voz_id)
          resumo = `Voz criada para ${personagem.nome} (tentativa ${resultado.aprovada.tentativa}).`
        } else {
          resumo = `Voz criada e guardada na série; ${personagem.nome} manteve a voz atual.`
        }
      } else {
        resumo = `Nenhuma variação passou na checagem (${resultado.tentativas} tentativas). ${resultado.motivos.join(' ')}`.trim()
      }
      banco.prepare('UPDATE personagens SET voz_tentada_em = ? WHERE id = ?').run(agora(), personagem_id)
      reportar(99, resumo)
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  }
}

// Melhor esforço: sem medidor ou com falha na medição, a voz fica sem medidas (medida depois, uma vez só).
async function gravar_medidas_da_aprovada(deps: DepsJobCriarVozPersonagem, voz_id: string, wav: string, signal: AbortSignal): Promise<void> {
  if (!deps.medidor) return
  try {
    const r = await deps.medidor.medir(wav, signal)
    if (r.estado === 'ok') gravar_medidas_voz(deps.banco, voz_id, r.medidas)
  } catch { /* a voz já está aprovada: medir é um adicional */ }
}

function tem_fala_sintetizada(banco: DatabaseSync, projeto_id: string, nome: string): boolean {
  return Boolean(banco
    .prepare("SELECT 1 FROM cenas WHERE projeto_id = ? AND falante = ? AND coalesce(voz_audio, '') <> '' LIMIT 1")
    .get(projeto_id, nome.trim()))
}
