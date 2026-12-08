// F3 · T-2 · Serviço de TTS (Kokoro-TTS): ponte Node↔Python via função injetável
// (design D-3). Padrão da F2: FuncaoFfmpeg em job_exportar.ts. Testes injetam
// fake; produção chama o Python embutido. O execFile não expõe o stdin do filho,
// então usamos o spawn do node:child_process (mesmo módulo) para escrever o
// pedido JSON na stdin e ler a resposta JSON na stdout.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { config_padrao } from '../config'
import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { genero_da_voz, separar_ajuste, separar_provedor, type GeneroVoz } from './voz'
import { cliente_http_real, sintetizar_elevenlabs, type ClienteHttp } from './elevenlabs'
import { ErroOperacional } from './erros'
import { criar_executar_ffmpeg, type ExecutarFfmpeg } from './executar_ffmpeg'
import { probes_reais } from './ferramentas'
import { VOZES_DERIVADAS, componentes_da_voz, type FaixaEtaria } from './vozes_derivadas'
import type { OrigemVoz, ProvedorVoz, VozProvedor } from './provedores_voz'
import type { ProvedorVoxcpm } from './provedor_voxcpm'

export interface VozTts { id: string; nome: string; genero?: GeneroVoz | null }
// A rota devolve sempre o gênero (derivado do id; null quando desconhecido).
export type VozComGenero = VozTts & { genero: GeneroVoz | null; faixa_etaria: FaixaEtaria }
// `gpu` (vozes-gratis 2.4): GPU escolhida pelo agendador; só o VoxCPM2 a usa (o Kokoro não a recebe).
// `deslocamento_semente` (vozes-gratis 3.3): somado à semente salva da voz VoxCPM2 na nova tentativa.
export interface PedidoSintese { texto: string; voz: string; saida: string; pesos: string; velocidade?: number; gpu?: string; deslocamento_semente?: number }
export type ResultadoPonte = { ok: boolean; erro?: string; sugestao?: string }
export interface SinteseResultado {
  ok: boolean
  caminho: string | null
  erro: string | null
  sugestao: string | null
}
export type FuncaoListarVozes = () => Promise<VozTts[]> | VozTts[]
// executor-jobs · D-9 · `signal` (opcional): ao abortar, a ponte mata o processo filho do Kokoro.
export type FuncaoSintetizar = (pedido: PedidoSintese, signal?: AbortSignal) => Promise<ResultadoPonte>

const ERRO_PADRAO = 'Falha ao sintetizar a voz.'
const SUGESTAO_PADRAO = 'Confira o Kokoro-TTS no painel Ferramentas e tente de novo.'
const ERRO_CANCELADO = 'A síntese da voz foi cancelada.'
const SUGESTAO_CANCELADO = 'Sintetize a voz de novo quando quiser.'
const ERRO_AUSENTE = 'Kokoro-TTS não está instalado nesta máquina.'
const SUGESTAO_AUSENTE = 'Instale o Kokoro-TTS no painel Ferramentas (ação idempotente) e tente de novo.'

const python = () => { const p = config_padrao().caminho_python; return existsSync(p) ? p : null }
const script = () => config_padrao().script_tts
// F3 · T-3.3 · Exportado como default do job `sintetizar_voz` (deps.pesos).
export function pesos_padrao(): string {
  return path.join(config_padrao().dir_ferramentas, 'kokoro', 'pesos')
}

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

// spawn real do node:child_process; a asserção é segura porque com stdio
// 'pipe' os três canais existem sempre.
const spawnar_real: FuncaoSpawn = (binario, args, ops) => spawn(binario, args, ops) as unknown as FilhoProcesso

// Chama o Python embutido com `stdin` (JSON) e devolve o corpo JSON da stdout.
// Nunca lança: motor ausente ou falha vira { ok:false, ... }.
function chamar_python(stdin: Record<string, unknown>, signal?: AbortSignal): Promise<ResultadoPonte & { vozes?: VozTts[] }> {
  const binario = python()
  if (!binario || !existsSync(script())) return Promise.resolve({ ok: false, erro: ERRO_AUSENTE, sugestao: SUGESTAO_AUSENTE })
  return chamar_python_com(binario, stdin, spawnar_real, signal)
}

// corrigir-lora-shutdown D-3: corpo do spawn extraído como função exportada
// com seam de spawn injetável (testes usam um filho fake). Mesma semântica
// de antes, menos o EPIPE: se o Python morrer antes de ler a stdin, o erro
// do pipe sem handler vira exceção não capturada e derruba o processo Node;
// o handler abaixo apenas ignora, porque o close (código ≠ 0) já resolve o
// resultado em pt-BR.
export function chamar_python_com(binario: string, stdin: Record<string, unknown>, spawnar: FuncaoSpawn = spawnar_real, signal?: AbortSignal): Promise<ResultadoPonte & { vozes?: VozTts[] }> {
  return new Promise((resolve) => {
    const cancelada = { ok: false, erro: ERRO_CANCELADO, sugestao: SUGESTAO_CANCELADO }
    if (signal?.aborted) { resolve(cancelada); return }
    // No Windows o Python usa cp1252 em pipes; força UTF-8 para que as mensagens
    // em pt-BR (stderr) e o JSON (stdin/stdout) cheguem com acentuação correta.
    const env = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }
    const filho = spawnar(binario, [script()], { stdio: ['pipe', 'pipe', 'pipe'], env })
    let saida = ''
    let falha = ''
    // executor-jobs · D-9 · Abort: mata o filho e resolve na hora (não espera o close).
    const ao_abortar = (): void => { clearTimeout(timer); filho.kill(); resolve(cancelada) }
    const timer = setTimeout(() => filho.kill(), 5 * 60 * 1000)
    signal?.addEventListener('abort', ao_abortar, { once: true })
    filho.stdout.on('data', (d: unknown) => { saida += String(d) })
    filho.stderr.on('data', (d: unknown) => { falha += String(d) })
    filho.on('error', () => { clearTimeout(timer); signal?.removeEventListener('abort', ao_abortar); resolve({ ok: false, erro: ERRO_PADRAO, sugestao: SUGESTAO_PADRAO }) })
    filho.on('close', (codigo: number | null) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', ao_abortar)
      if (codigo !== 0) { resolve({ ok: false, erro: (falha || saida || '').toString().trim() || ERRO_PADRAO, sugestao: SUGESTAO_PADRAO }); return }
      try { resolve(JSON.parse(saida) as ResultadoPonte & { vozes?: VozTts[] }) }
      catch { resolve({ ok: false, erro: 'Resposta inválida do sintetizador Python.', sugestao: SUGESTAO_PADRAO }) }
    })
    filho.stdin.on('error', () => { /* EPIPE ignorado: o close já resolve o resultado em pt-BR */ })
    filho.stdin.write(JSON.stringify(stdin)); filho.stdin.end()
  })
}

// Listar vozes: motor presente → lista; ausente → [] (spec: 200 com lista vazia,
// nunca 500). Nunca lança.
export const vozes_reais: FuncaoListarVozes = async () => {
  const corpo = await chamar_python({ acao: 'vozes', pesos: pesos_padrao() })
  return corpo.ok && Array.isArray(corpo.vozes) ? corpo.vozes : []
}

// Síntese: ok → { ok:true }; falha → ok:false com erro/sugestao em pt-BR.
export const tts_real: FuncaoSintetizar = async (pedido: PedidoSintese, signal?: AbortSignal) => {
  const corpo = await chamar_python({ acao: 'sintetizar', texto: pedido.texto, voz: pedido.voz, saida: pedido.saida, pesos: pedido.pesos, ...(pedido.velocidade !== undefined && pedido.velocidade !== 1 ? { velocidade: pedido.velocidade } : {}) }, signal)
  if (corpo.ok) return { ok: true }
  return { ok: false, erro: corpo.erro ?? ERRO_PADRAO, sugestao: corpo.sugestao ?? SUGESTAO_PADRAO }
}

export async function listar_vozes(funcao: FuncaoListarVozes = vozes_reais): Promise<VozComGenero[]> {
  try {
    const lista = await funcao()
    if (!Array.isArray(lista)) return []
    const ids = new Set(lista.map((v) => v.id))
    const derivadas = VOZES_DERIVADAS
      .filter((d) => componentes_da_voz(d.id).every((c) => ids.has(c)))
      .map((d) => ({ id: d.id, nome: d.nome, faixa_etaria: d.faixa_etaria }))
    return [...lista, ...derivadas].map((v) => ({ faixa_etaria: 'adulto' as FaixaEtaria, ...v, genero: genero_da_voz(v.id) }))
  } catch {
    return [] // motor ausente / rejeição do fake: lista vazia, nunca lança
  }
}

// voz-provedores · 1.2 · Adaptador Kokoro do catálogo unificado (design D2). Embrulha
// `listar_vozes` (que continua devolvendo ids nativos) e completa os metadados que o
// provedor não informa. Custo zero: o Kokoro roda na máquina.
const AVISO_KOKORO = 'O Kokoro-TTS não está instalado ou não tem vozes instaladas nesta máquina.'

// `@tom/@vel` é ajuste; `id:peso+id:peso` é mistura; ids com prefixo "p" são as vozes
// pt-BR originais do motor; o resto veio da biblioteca (outros idiomas).
function origem_kokoro(id_nativo: string): OrigemVoz {
  if (id_nativo.includes('@')) return 'ajuste'
  if (id_nativo.includes('+')) return 'mistura'
  if (id_nativo.startsWith('p')) return 'original'
  return 'biblioteca'
}

export function provedor_kokoro(funcao: FuncaoListarVozes = vozes_reais): ProvedorVoz {
  return {
    nome: 'kokoro',
    aviso_indisponivel: AVISO_KOKORO,
    listar: async (): Promise<VozProvedor[]> => {
      const lista = await listar_vozes(funcao)
      return lista.map((v) => ({
        id: v.id,
        nome: v.nome,
        idioma: v.id.startsWith('p') ? 'pt-BR' : null,
        genero: v.genero,
        faixa_etaria: v.faixa_etaria,
        origem: origem_kokoro(v.id),
      }))
    },
    custo_creditos_por_caractere: 0,
    modelo_padrao: 'kokoro',
  }
}

// vozes-por-idade · D2 · ffmpeg padrão: o do app; null quando não instalado.
function ffmpeg_padrao(): ExecutarFfmpeg | null {
  const binario = probes_reais().ffmpeg_binario()
  return binario ? criar_executar_ffmpeg(binario) : null
}

function falha(erro: string, sugestao: string): SinteseResultado {
  return { ok: false, caminho: null, erro, sugestao }
}

// voz-provedores · 1.4 · Roteador (design D3): o 5º parâmetro traz a chave/cliente do
// ElevenLabs. Ausente = configuração do ambiente com o cliente HTTP real.
export interface OpcoesEleven { chave: string | null; cliente?: ClienteHttp }

// configuracao-provedores · 1.4 · D4 · Origem da chave/cliente quando `sintetizar` não recebe
// `eleven`, consultada a cada síntese. O servidor liga o repositório de provedores; `null`
// volta ao padrão (ambiente memoizado, cliente real). Testes restauram com `null`.
export type OrigemEleven = () => Promise<OpcoesEleven>
const origem_eleven_padrao: OrigemEleven = async () => ({ chave: config_padrao().elevenlabs_api_key })
let origem_eleven: OrigemEleven = origem_eleven_padrao
export function definir_origem_eleven(fn: OrigemEleven | null): void {
  origem_eleven = fn ?? origem_eleven_padrao
}

const MODELO_ELEVEN = 'eleven_multilingual_v2'
const ERRO_ELEVEN_SEM_FFMPEG = 'O ffmpeg não está instalado, e o ElevenLabs precisa dele para normalizar o áudio.'
const SUGESTAO_ELEVEN_SEM_FFMPEG = 'Instale o ffmpeg no painel Sistema e tente de novo.'
const ERRO_ELEVEN_AJUSTE = 'O ajuste de tom e a mistura de vozes são só do Kokoro; esta voz do ElevenLabs não aceita @ ou +.'
const SUGESTAO_ELEVEN_AJUSTE = 'Escolha uma voz do ElevenLabs sem ajuste ou volte para uma voz do Kokoro.'
const ERRO_NORMALIZAR = 'Falha ao normalizar o áudio do ElevenLabs.'
const SUGESTAO_NORMALIZAR = 'Confira o ffmpeg no painel Sistema e tente de novo.'

// Nuvem: MP3 cru num temporário único da mesma pasta, normalizado para WAV mono 16 bits
// 24 kHz. O bruto sai sempre; falha não toca em `pedido.saida` e nunca cai para o Kokoro.
async function sintetizar_pelo_eleven(
  pedido: PedidoSintese,
  id: string,
  executar: ExecutarFfmpeg | null,
  signal: AbortSignal | undefined,
  opcoes: OpcoesEleven,
): Promise<SinteseResultado> {
  if (id.includes('@') || id.includes('+')) return falha(ERRO_ELEVEN_AJUSTE, SUGESTAO_ELEVEN_AJUSTE)
  if (!executar) return falha(ERRO_ELEVEN_SEM_FFMPEG, SUGESTAO_ELEVEN_SEM_FFMPEG)
  if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
  const bruto = path.join(path.dirname(pedido.saida), `${path.parse(pedido.saida).name}.eleven-${randomUUID()}.mp3`)
  try {
    const corpo = await sintetizar_elevenlabs(opcoes.cliente ?? cliente_http_real, {
      chave: opcoes.chave ?? '',
      voice_id: id,
      texto: pedido.texto,
      modelo: MODELO_ELEVEN,
      saida: bruto,
      sinal: signal,
    })
    if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
    if (!corpo.ok) return falha(corpo.erro ?? ERRO_PADRAO, corpo.sugestao ?? SUGESTAO_PADRAO)
    const args = ['-y', '-i', bruto, '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', pedido.saida]
    try { await executar(args, { signal }) }
    catch (erro: unknown) {
      if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
      return falha(erro instanceof Error ? erro.message : ERRO_NORMALIZAR, SUGESTAO_NORMALIZAR)
    }
    if (signal?.aborted) return falha(ERRO_CANCELADO, SUGESTAO_CANCELADO)
    return { ok: true, caminho: pedido.saida, erro: null, sugestao: null }
  } finally {
    rmSync(bruto, { force: true })
  }
}

// vozes-gratis · 2.4 · D2 · Provedor VoxCPM2 ligado pelo servidor (como a origem do ElevenLabs);
// `null` = não ligado: a síntese `voxcpm/...` falha em pt-BR e nunca cai no Kokoro.
let provedor_voxcpm: ProvedorVoxcpm | null = null
export function definir_provedor_voxcpm(p: ProvedorVoxcpm | null): void {
  provedor_voxcpm = p
}
export function provedor_voxcpm_atual(): ProvedorVoxcpm | null {
  return provedor_voxcpm
}
const ERRO_VOXCPM_NAO_LIGADO = 'O VoxCPM2 não está instalado nesta máquina.'
const SUGESTAO_VOXCPM_NAO_LIGADO = 'Instale o VoxCPM2 no painel Ferramentas e tente de novo.'
// Sem GPU escolhida (prévia ou máquina sem GPU listada), a primeira.
const GPU_PADRAO_VOXCPM = '0'

// O Kokoro gera com a voz base e velocidade vel/p; havendo @tom/@vel, o ffmpeg muda a taxa (asetrate) e reamostra para 24 kHz.
export async function sintetizar(pedido: PedidoSintese, funcao: FuncaoSintetizar = tts_real, signal?: AbortSignal, ffmpeg?: ExecutarFfmpeg | null, eleven?: OpcoesEleven): Promise<SinteseResultado> {
  // O provedor vem do id qualificado; id legado sem `/` continua Kokoro.
  const { provedor, id } = separar_provedor(pedido.voz)
  if (provedor === 'eleven') {
    const opcoes = eleven ?? await origem_eleven()
    return sintetizar_pelo_eleven(pedido, id, ffmpeg === undefined ? ffmpeg_padrao() : ffmpeg, signal, opcoes)
  }
  if (provedor === 'voxcpm') {
    if (!provedor_voxcpm) return falha(ERRO_VOXCPM_NAO_LIGADO, SUGESTAO_VOXCPM_NAO_LIGADO)
    try {
      const deslocamento = pedido.deslocamento_semente ? { deslocamento_semente: pedido.deslocamento_semente } : {}
      return await provedor_voxcpm.sintetizar({ texto: pedido.texto, id, saida: pedido.saida, ...deslocamento }, pedido.gpu ?? GPU_PADRAO_VOXCPM, signal)
    } catch (erro: unknown) {
      if (erro instanceof ErroOperacional) return falha(erro.mensagem, erro.sugestao)
      return falha(erro instanceof Error ? erro.message : ERRO_VOXCPM_NAO_LIGADO, SUGESTAO_VOXCPM_NAO_LIGADO)
    }
  }
  let ajuste
  try { ajuste = separar_ajuste(id) }
  catch (e: unknown) {
    if (e instanceof ErroOperacional) return falha(e.mensagem, e.sugestao)
    return falha(e instanceof Error ? e.message : ERRO_PADRAO, SUGESTAO_PADRAO)
  }
  const ajustar = ajuste.tom !== null || ajuste.vel !== null
  let executar: ExecutarFfmpeg | null = null
  if (ajustar) {
    executar = ffmpeg === undefined ? ffmpeg_padrao() : ffmpeg
    if (!executar) return falha('O ffmpeg não está instalado, e esta voz pede ajuste de tom.', 'Instale o ffmpeg no painel Sistema e tente de novo.')
  }
  const bruto = ajustar ? path.join(path.dirname(pedido.saida), `${path.parse(pedido.saida).name}.bruto${path.extname(pedido.saida)}`) : pedido.saida
  const p = 2 ** ((ajuste.tom ?? 0) / 12)
  const velocidade = Number(((ajuste.vel ?? 1) / p).toFixed(6))
  let corpo: ResultadoPonte
  try {
    const { gpu: _gpu, deslocamento_semente: _deslocamento, ...sem_gpu } = pedido
    corpo = await funcao({ ...sem_gpu, voz: ajuste.base, saida: bruto, ...(ajustar ? { velocidade } : {}) }, signal)
  } catch (erro: unknown) {
    return falha(erro instanceof Error ? erro.message : ERRO_PADRAO, SUGESTAO_PADRAO)
  }
  if (!corpo.ok) return falha(corpo.erro ?? ERRO_PADRAO, corpo.sugestao ?? SUGESTAO_PADRAO)
  if (executar) {
    const args = ['-y', '-i', bruto, '-af', `asetrate=${Math.round(24000 * p)},aresample=24000`, '-ac', '1', '-c:a', 'pcm_s16le', pedido.saida]
    try { await executar(args, { signal }) }
    catch (erro: unknown) { return falha(erro instanceof Error ? erro.message : 'Falha ao ajustar o tom da voz.', 'Confira o ffmpeg no painel Sistema e tente de novo.') }
    finally { rmSync(bruto, { force: true }) }
  }
  return { ok: true, caminho: pedido.saida, erro: null, sugestao: null }
}
