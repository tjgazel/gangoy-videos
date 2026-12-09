// F3 · T-2 · Serviço de TTS. vozes-padrao · 3.1 · O único provedor de voz é o VoxCPM2:
// `sintetizar` valida o id qualificado (`voxcpm/<id>`) e repassa ao provedor ligado pelo
// servidor. Id sem o prefixo é recusado em pt-BR sem chamar nenhum motor.
// Os tipos de processo filho abaixo são usados pelo motor do VoxCPM2 e pelo transcritor.
import { separar_provedor } from './voz'
import { ErroOperacional } from '../nucleo/erros'
import type { ProvedorVoxcpm } from './provedor_voxcpm'

// `gpu` (vozes-gratis 2.4): GPU escolhida pelo agendador.
// `deslocamento_semente` (vozes-gratis 3.3): somado à semente salva da voz na nova tentativa.
export interface PedidoSintese { texto: string; voz: string; saida: string; gpu?: string; deslocamento_semente?: number }
export interface SinteseResultado {
  ok: boolean
  caminho: string | null
  erro: string | null
  sugestao: string | null
}
// Síntese injetável (testes trocam o VoxCPM2 por um falso). Nunca deve lançar: a falha vem em
// `ok: false` com erro e sugestão em pt-BR. `SinteseResultado` cabe aqui.
export interface ResultadoSintetizar { ok: boolean; erro?: string | null; sugestao?: string | null }
export type FuncaoSintetizar = (pedido: PedidoSintese, signal?: AbortSignal) => Promise<ResultadoSintetizar>

// Seam de spawn: devolve o processo filho com os canais que usamos. Com
// stdio 'pipe', stdin/stdout/stderr nunca são null, então a estrutura
// abaixo descreve exatamente o que o corpo do Promise acessa.
export interface CanalProcesso {
  // any[] aceita tanto os handlers tipados do corpo (codigo: number|null)
  // quanto os listeners de EventEmitter do node:events.
  on(evento: string, fn: (...args: any[]) => void): unknown
}
export interface StdinProcesso extends CanalProcesso {
  write(dado: string): boolean
  end(): void
}
export interface FilhoProcesso {
  stdin: StdinProcesso
  stdout: CanalProcesso
  stderr: CanalProcesso
  on(evento: string, fn: (...args: any[]) => void): unknown
  kill(): boolean
}
export type FuncaoSpawn = (binario: string, args: string[], ops: { stdio: ['pipe', 'pipe', 'pipe']; env?: NodeJS.ProcessEnv }) => FilhoProcesso

function falha(erro: string, sugestao: string): SinteseResultado {
  return { ok: false, caminho: null, erro, sugestao }
}

// vozes-gratis · 2.4 · D2 · Provedor VoxCPM2 ligado pelo servidor; `null` = não ligado: a
// síntese falha em pt-BR.
let provedor_voxcpm: ProvedorVoxcpm | null = null
export function definir_provedor_voxcpm(p: ProvedorVoxcpm | null): void {
  provedor_voxcpm = p
}
export function provedor_voxcpm_atual(): ProvedorVoxcpm | null {
  return provedor_voxcpm
}
const ERRO_VOXCPM_NAO_LIGADO = 'O VoxCPM2 não está instalado nesta máquina.'
const SUGESTAO_VOXCPM_NAO_LIGADO = 'Instale o VoxCPM2 no painel Ferramentas e tente de novo.'
const SUGESTAO_ID = 'Escolha uma voz do VoxCPM2 para o narrador ou o personagem e gere a cena de novo.'
// Sem GPU escolhida (prévia ou máquina sem GPU listada), a primeira.
const GPU_PADRAO_VOXCPM = '0'

// Valida o id e sintetiza pelo VoxCPM2. Nunca lança: id recusado ou falha do motor viram ok: false.
export async function sintetizar(pedido: PedidoSintese, signal?: AbortSignal): Promise<SinteseResultado> {
  let id: string
  try { id = separar_provedor(pedido.voz).id }
  catch (e: unknown) {
    if (e instanceof ErroOperacional) return falha(e.mensagem, e.sugestao ?? SUGESTAO_ID)
    return falha(e instanceof Error ? e.message : 'Voz inválida.', SUGESTAO_ID)
  }
  if (!provedor_voxcpm) return falha(ERRO_VOXCPM_NAO_LIGADO, SUGESTAO_VOXCPM_NAO_LIGADO)
  try {
    const deslocamento = pedido.deslocamento_semente ? { deslocamento_semente: pedido.deslocamento_semente } : {}
    return await provedor_voxcpm.sintetizar({ texto: pedido.texto, id, saida: pedido.saida, ...deslocamento }, pedido.gpu ?? GPU_PADRAO_VOXCPM, signal)
  } catch (erro: unknown) {
    if (erro instanceof ErroOperacional) return falha(erro.mensagem, erro.sugestao ?? SUGESTAO_VOXCPM_NAO_LIGADO)
    return falha(erro instanceof Error ? erro.message : ERRO_VOXCPM_NAO_LIGADO, SUGESTAO_VOXCPM_NAO_LIGADO)
  }
}
