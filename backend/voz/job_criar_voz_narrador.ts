// vozes-das-referencias · 4.3 · Manipulador `criar_voz_narrador` (design D5, D6, D8): desenha a voz do narrador da série
// pelo perfil de uma referência (só descrição em texto e semente, nunca áudio de referência), busca a variação
// aprovada, salva-a como voz desenhada da série e a torna o narrador. Motor, ffmpeg, checagem, chat e modelo são injetados.
import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { faixa_alvo, type SotaqueNarrador } from '../../compartilhado/contratos/narrador'
import type { ChecagemVoz } from '../../compartilhado/contratos/checagem_voz'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import type { ExecutarFfmpeg } from '../nucleo/executar_ffmpeg'
import { obter_projeto } from '../projetos/projetos'
import type { FuncaoChatOllama } from '../roteiro/enredo'
import { buscar_variacao_voz } from './buscar_variacao_voz'
import type { PedidoChecagem } from './checagem_voz'
import type { FaixaVoz, GeneroVoz } from './descrever_voz'
import { descrever_voz_narrador } from './descrever_voz_narrador'
import { gravar_medidas_voz } from './medidas_voz'
import type { MedidorVoz } from './medidor_voz'
import type { MotorVoxcpm } from './motor_voxcpm'
import { idioma_do_projeto } from './palavras_cena'
import { perfis_da_serie, timbres_a_evitar } from './perfil_narrador_serie'
import { args_normalizar_voxcpm } from './provedor_voxcpm'
import type { VozesLocais } from './vozes_locais'

export interface DepsJobCriarVozNarrador {
  banco: DatabaseSync
  vozes: (workspace: string) => VozesLocais
  motor: Pick<MotorVoxcpm, 'sintetizar'>
  gpu_voz: () => string
  ffmpeg: ExecutarFfmpeg
  checar_audio: (pedido: PedidoChecagem, signal?: AbortSignal) => Promise<ChecagemVoz>
  chat: FuncaoChatOllama
  /** Modelo do sistema; pode lançar sem modelo (o job segue só com a descrição das medidas). */
  modelo: () => string
  medidor?: MedidorVoz
}

export interface ParametrosCriarVozNarrador {
  projeto_id: string
  referencia_id: string
  genero?: GeneroVoz | null
  faixa_etaria?: FaixaVoz | null
  sotaque?: SotaqueNarrador | null
  workspace: string
}

const SUGESTAO = 'Confira a série e a referência e tente de novo.'
const PREFIXO_NOME = 'Narrador · '

function ler_parametros(bruto: unknown): ParametrosCriarVozNarrador {
  const d = bruto as Partial<ParametrosCriarVozNarrador> | null
  if (!d || typeof d.projeto_id !== 'string' || typeof d.referencia_id !== 'string' || typeof d.workspace !== 'string') {
    throw new ErroOperacional('O job de voz do narrador não trouxe os dados do pedido.', SUGESTAO)
  }
  return d as ParametrosCriarVozNarrador
}

const chave_nome = (n: string): string => n.trim().toLocaleLowerCase('pt-BR')

export function nome_voz_narrador(vozes: VozesLocais, serie: string): string {
  const usados = new Set(vozes.listar().map((v) => chave_nome(v.nome)))
  const base = `${PREFIXO_NOME}${serie}`
  let nome = base
  for (let n = 2; usados.has(chave_nome(nome)); n++) nome = `${base} ${n}`
  return nome
}

function modelo_seguro(deps: DepsJobCriarVozNarrador): string {
  try { return deps.modelo() } catch { return '' }
}

export function criar_manipulador_criar_voz_narrador(deps: DepsJobCriarVozNarrador): ManipuladorJob {
  return async ({ job, parametros, signal, reportar }) => {
    const { banco } = deps
    const p = ler_parametros(parametros)
    const projeto = obter_projeto(banco, p.projeto_id)
    if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Verifique o ID do projeto e tente de novo.')
    const da_referencia = perfis_da_serie(banco, p.projeto_id).find((x) => x.referencia_id === p.referencia_id)
    if (!da_referencia) throw new ErroOperacional('A referência não é desta série ou está sem perfil de narrador.', SUGESTAO)
    const { perfil } = da_referencia
    const genero = p.genero ?? perfil.genero
    if (!genero) throw new ErroOperacional('O perfil do narrador está sem gênero.', 'Escolha o gênero do narrador para gerar a voz.')
    const faixa_etaria = p.faixa_etaria ?? perfil.faixa_etaria
    const idioma = idioma_do_projeto(banco, projeto.canal_id) === 'en' ? 'en' : 'pt'
    const vozes = deps.vozes(p.workspace)
    const feitas = vozes.listar().filter((v) => v.projeto_id === p.projeto_id && v.nome.startsWith(PREFIXO_NOME)).length

    reportar(5, 'Descrevendo a voz')
    const descricao = await descrever_voz_narrador(deps.chat, modelo_seguro(deps), {
      genero, faixa_etaria, altura_hz: perfil.altura_hz, ppm_fala: perfil.ppm_fala, variacao_st: perfil.variacao_st, tom: perfil.tom,
      sotaque: perfil.sotaque, idioma_referencia: da_referencia.idioma, idioma_canal: idioma, sotaque_escolhido: p.sotaque ?? null,
    }, signal)

    const pasta = path.join(p.workspace, '.tmp', 'vozes_narrador', job.id)
    mkdirSync(pasta, { recursive: true })
    try {
      const gpu = job.gpu ?? deps.gpu_voz()
      const resultado = await buscar_variacao_voz({
        // Só descrição e semente vão ao motor: nenhum áudio de referência (D5).
        sintetizar: async (s, sinal) => {
          const bruto = s.saida.replace(/\.wav$/, '.bruto.wav')
          await deps.motor.sintetizar({ texto: s.texto, descricao: s.descricao, semente: s.semente, saida: bruto }, gpu, sinal)
          await deps.ffmpeg(args_normalizar_voxcpm(bruto, s.saida), { signal: sinal })
        },
        checar: (c, sinal) => deps.checar_audio(c, sinal),
        reportar: (n, total) => reportar(10 + (85 * (n - 1)) / total, `Tentativa ${n} de ${total}`),
      }, {
        chave_semente: `narrador:${p.projeto_id}:${feitas}`, descricao, idioma, genero, faixa_etaria,
        faixa_f0: faixa_alvo(perfil.altura_hz, genero, faixa_etaria), evitar: timbres_a_evitar(banco, p.projeto_id),
        projeto_id: p.projeto_id, pasta,
      }, signal)
      signal.throwIfAborted()

      let resumo: string
      if (resultado.aprovada) {
        const voz = vozes.criar_desenhada({
          nome: nome_voz_narrador(vozes, projeto.titulo), genero, faixa_etaria,
          descricao: resultado.aprovada.descricao, semente: resultado.aprovada.semente, projeto_id: p.projeto_id, idioma,
        })
        await gravar_medidas_da_aprovada(deps, voz.id, path.join(pasta, `tentativa_${resultado.aprovada.tentativa}.wav`), signal)
        banco.prepare('UPDATE projetos SET voz_narrador = ?, atualizado_em = ? WHERE id = ?').run(voz.voz_id, Date.now(), p.projeto_id)
        resumo = `Voz do narrador criada (tentativa ${resultado.aprovada.tentativa}).`
      } else {
        resumo = `Nenhuma variação passou na checagem (${resultado.tentativas} tentativas); o narrador continua o mesmo. ${resultado.motivos.join(' ')}`.trim()
      }
      reportar(99, resumo)
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  }
}

// Melhor esforço: sem medidor ou com falha na medição, a voz fica sem medidas.
async function gravar_medidas_da_aprovada(deps: DepsJobCriarVozNarrador, voz_id: string, wav: string, signal: AbortSignal): Promise<void> {
  if (!deps.medidor) return
  try {
    const r = await deps.medidor.medir(wav, signal)
    if (r.estado === 'ok') gravar_medidas_voz(deps.banco, voz_id, r.medidas)
  } catch { /* a voz já está aprovada: medir é um adicional */ }
}
