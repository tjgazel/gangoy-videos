// vozes-gratis · 2.4 · Provedor VoxCPM2 (design D2 e D3; spec voz-local-voxcpm — 'Síntese pelo
// VoxCPM2'; spec voz-tts — 'Catálogo com o VoxCPM2'). Lista as vozes próprias como
// `voxcpm/<id>` (com o idioma da voz: `pt`, `en` ou nulo) e sintetiza pelo motor residente na GPU do job:
// descrição + semente (desenhada) ou referência + transcrição + semente (clonada). O motor grava
// um WAV bruto num temporário; o ffmpeg o normaliza para WAV mono 16 bits de 24 kHz num segundo
// temporário, que só vira `saida` no sucesso. Falha nunca toca em `saida`.
// vozes-padrao · D10 · Motor não pronto: o aviso do catálogo é o `motivo` da sonda (cita os 8 GB).
import { renameSync, rmSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { ErroOperacional } from '../nucleo/erros'
import type { ExecutarFfmpeg } from '../nucleo/executar_ffmpeg'
import type { MotorVoxcpm } from './motor_voxcpm'
import type { ProvedorVoz, VozProvedor } from './provedores_voz'
import type { VozesLocais } from './vozes_locais'

export interface DepsProvedorVoxcpm {
  vozes: Pick<VozesLocais, 'listar' | 'obter'>
  motor: Pick<MotorVoxcpm, 'sintetizar'>
  // A ferramenta está instalada? (a sonda real vem na tarefa 2.6)
  pronto: () => boolean | Promise<boolean>
  // vozes-padrao · D10 · Motivo da última sonda (lido depois de `pronto`); ausente, o aviso padrão.
  motivo?: () => string | null
  ffmpeg: ExecutarFfmpeg | null
}

export interface PedidoVoxcpm {
  texto: string
  id: string // id nativo, sem o prefixo `voxcpm/`
  saida: string
  // vozes-gratis 3.3: nova tentativa da checagem de pronúncia usa a semente salva + 1000·n.
  deslocamento_semente?: number
}

export interface ResultadoVoxcpm {
  ok: boolean
  caminho: string | null
  erro: string | null
  sugestao: string | null
}

export interface ProvedorVoxcpm {
  // Adaptador do catálogo unificado; motor não pronto = indisponível (vira aviso).
  catalogo(): Promise<ProvedorVoz>
  sintetizar(pedido: PedidoVoxcpm, gpu: string, signal?: AbortSignal): Promise<ResultadoVoxcpm>
}

export const AVISO_VOXCPM_AUSENTE = 'A voz do app exige uma placa NVIDIA com 8 GB ou mais e o VoxCPM2 instalado no painel Ferramentas.'
export const AVISO_VOXCPM_SEM_VOZES = 'O VoxCPM2 está pronto, mas não há nenhuma voz cadastrada. Restaure as vozes padrão ou crie uma voz.'
export const ERRO_VOXCPM_AUSENTE = 'O VoxCPM2 não está instalado nesta máquina.'
export const SUGESTAO_VOXCPM_AUSENTE = 'Instale o VoxCPM2 no painel Ferramentas e tente de novo.'
const ERRO_VOZ_INEXISTENTE = (id: string) => `A voz própria "voxcpm/${id}" não existe mais.`
const SUGESTAO_VOZ_INEXISTENTE = 'Escolha outra voz para o narrador ou para o personagem.'
const ERRO_SEM_REFERENCIA = 'Esta voz clonada não tem o áudio de referência.'
const SUGESTAO_SEM_REFERENCIA = 'Clone a voz de novo a partir de um áudio.'
const ERRO_AJUSTE = 'Esta voz do VoxCPM2 não aceita ajuste de tom nem mistura (@ ou +).'
const SUGESTAO_AJUSTE = 'Escolha a voz do VoxCPM2 sem ajuste.'
const ERRO_MOTOR = 'Falha ao sintetizar a voz com o VoxCPM2.'
const SUGESTAO_MOTOR = 'Confira o VoxCPM2 no painel Ferramentas e tente de novo.'
const ERRO_NORMALIZAR = 'Falha ao normalizar o áudio do VoxCPM2.'
const SUGESTAO_NORMALIZAR = 'Confira o ffmpeg no painel Sistema e tente de novo.'
const ERRO_CANCELADO = 'A síntese da voz foi cancelada.'
const SUGESTAO_CANCELADO = 'Sintetize a voz de novo quando quiser.'

// vozes-padrao · 4.9 · Argumentos do ffmpeg que normalizam o WAV bruto do motor: volume igual
// entre as falas (loudnorm) e o formato da voz do app (WAV mono 16 bits, 24 kHz). Compartilhado
// com a prévia do "Criar voz" (`rotas/vozes_locais.ts`) para os dois caminhos não divergirem.
export const FILTRO_LOUDNORM = 'loudnorm=I=-16:TP=-1.5:LRA=11'
export function args_normalizar_voxcpm(bruto: string, saida: string): string[] {
  return ['-y', '-i', bruto, '-af', FILTRO_LOUDNORM, '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', saida]
}
export const ERRO_SEM_FFMPEG = 'O ffmpeg não está instalado, e o VoxCPM2 precisa dele para normalizar o áudio.'
export const SUGESTAO_SEM_FFMPEG = 'Instale o ffmpeg no painel Sistema e tente de novo.'

function falha(erro: string, sugestao: string): ResultadoVoxcpm {
  return { ok: false, caminho: null, erro, sugestao }
}

// Erro do motor: ErroOperacional mantém mensagem e sugestão; o resto ganha o contexto do VoxCPM2.
function falha_de(e: unknown, erro_padrao: string, sugestao_padrao: string): ResultadoVoxcpm {
  if (e instanceof ErroOperacional) return falha(e.mensagem, e.sugestao ?? sugestao_padrao)
  const msg = e instanceof Error && e.message ? e.message : ''
  if (!msg) return falha(erro_padrao, sugestao_padrao)
  return falha(msg.includes('VoxCPM2') ? msg : `${erro_padrao} ${msg}`, sugestao_padrao)
}

export function criar_provedor_voxcpm(deps: DepsProvedorVoxcpm): ProvedorVoxcpm {
  const pronto = async (): Promise<boolean> => {
    try { return Boolean(await deps.pronto()) } catch { return false }
  }
  const motivo_sonda = (): string | null => {
    try { return deps.motivo?.() || null } catch { return null }
  }

  return {
    async catalogo(): Promise<ProvedorVoz> {
      const disponivel = await pronto()
      return {
        nome: 'voxcpm',
        // Pronto e sem vozes: o catálogo avisa que falta criar uma (e não que falta instalar).
        aviso_indisponivel: disponivel ? AVISO_VOXCPM_SEM_VOZES : (motivo_sonda() ?? AVISO_VOXCPM_AUSENTE),
        disponivel,
        listar: async (): Promise<VozProvedor[]> =>
          deps.vozes.listar().map((v) => ({
            id: v.id,
            nome: v.nome,
            idioma: v.idioma ?? null,
            genero: v.genero,
            faixa_etaria: v.faixa_etaria ?? 'adulto',
            origem: v.tipo === 'desenhada' ? 'design' : 'clonada',
            padrao: v.padrao,
            ...(v.projeto_id ? { projeto_id: v.projeto_id } : {}),
            // vozes-ampliadas · 2.3 · Origem e licença da padrão clonada (as demais não trazem).
            ...(v.fonte ? { fonte: v.fonte, licenca: v.licenca ?? null, link_fonte: v.link_fonte ?? null } : {}),
          })),
      }
    },

    async sintetizar(pedido, gpu, signal) {
      if (pedido.id.includes('@') || pedido.id.includes('+')) return falha(ERRO_AJUSTE, SUGESTAO_AJUSTE)
      if (!(await pronto())) return falha(ERRO_VOXCPM_AUSENTE, SUGESTAO_VOXCPM_AUSENTE)
      const voz = deps.vozes.obter(pedido.id)
      if (!voz) return falha(ERRO_VOZ_INEXISTENTE(pedido.id), SUGESTAO_VOZ_INEXISTENTE)
      if (voz.tipo === 'clonada' && !voz.arquivo_referencia) return falha(ERRO_SEM_REFERENCIA, SUGESTAO_SEM_REFERENCIA)
      if (!deps.ffmpeg) return falha(ERRO_SEM_FFMPEG, SUGESTAO_SEM_FFMPEG)
      if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)

      const base = path.join(path.dirname(pedido.saida), `${path.parse(pedido.saida).name}.voxcpm-${randomUUID()}`)
      const bruto = `${base}.bruto.wav`
      const normalizado = `${base}.wav`
      try {
        try {
          await deps.motor.sintetizar({
            texto: pedido.texto,
            semente: (voz.semente ?? 0) + (pedido.deslocamento_semente ?? 0),
            saida: bruto,
            ...(voz.tipo === 'clonada'
              ? { referencia: voz.arquivo_referencia!, ...(voz.transcricao_referencia ? { transcricao_referencia: voz.transcricao_referencia } : {}) }
              : { descricao: voz.descricao ?? '' }),
          }, gpu, signal)
        } catch (e: unknown) {
          if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
          return falha_de(e, ERRO_MOTOR, SUGESTAO_MOTOR)
        }
        if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
        // Volume igualado (loudnorm) e formato da voz do app: WAV mono 16 bits, 24 kHz.
        const args = args_normalizar_voxcpm(bruto, normalizado)
        try { await deps.ffmpeg(args, { signal }) }
        catch (e: unknown) {
          if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
          return falha_de(e, ERRO_NORMALIZAR, SUGESTAO_NORMALIZAR)
        }
        if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
        renameSync(normalizado, pedido.saida)
        return { ok: true, caminho: pedido.saida, erro: null, sugestao: null }
      } finally {
        rmSync(bruto, { force: true })
        rmSync(normalizado, { force: true })
      }
    },
  }
}
