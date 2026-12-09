// voz-e-montagem-na-tela · Regras puras da montagem (D5, D6, D12): sem ffmpeg e sem banco,
// só leitura do sistema de arquivos. Usadas pela rota de export, pelo job e pelo estado.
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { pasta_cena } from '../nucleo/caminhos'
import type { ProblemaContrato } from '../nucleo/validar'
import type { FuncaoSondar } from '../nucleo/executar_ffmpeg'

export interface CenaMontagem {
  ordem: number
  texto_fala: string | null
  descricao: string
  // Último recurso para o início da legenda quando a sonda não mede o clipe.
  duracao_s?: number
}

export interface EstadoFinal {
  presente: boolean
  desatualizado: boolean
  mtime_ms: number | null
  tamanho_bytes: number | null
  // episodio-editavel · 3.2: nomes dos arquivos ao lado do final (null se não existem).
  legenda_srt: string | null
  legenda_vtt: string | null
  audio: string | null
}

// D5: a cena exige audio.wav quando o texto falado (mesma regra do job de voz) não é vazio.
export function audio_exigido(cena: Pick<CenaMontagem, 'texto_fala' | 'descricao'>): boolean {
  const texto = cena.texto_fala ?? cena.descricao
  return texto.trim() !== ''
}

// D6: devolve as faltas por cena, na ordem das cenas (vídeo antes do áudio). Vazio = pronto.
export function validar_montagem(workspace: string, alias: string, cenas: CenaMontagem[]): ProblemaContrato[] {
  const problemas: ProblemaContrato[] = []
  for (const cena of cenas) {
    const dir = pasta_cena(workspace, alias, cena.ordem)
    const campo = `cena_${cena.ordem}`
    if (!existsSync(path.join(dir, 'video.mp4'))) problemas.push({ campo, mensagem: 'sem video.mp4' })
    if (audio_exigido(cena) && !existsSync(path.join(dir, 'audio.wav'))) {
      problemas.push({ campo, mensagem: 'sem audio.wav' })
    }
  }
  return problemas
}

// D12: o final está desatualizado quando o mtime dele é menor ou igual ao maior mtime entre os
// video.mp4 e audio.wav existentes. `pasta` é a pasta do projeto (contém video_final.mp4 e cena_N/).
// episodios-e-documento · D8 · Nome do final: `video_final.mp4` (episódio único) ou `video_final_ep<n>.mp4`.
export function arquivo_final(episodio: number, multi: boolean): string {
  return multi ? `video_final_ep${episodio}.mp4` : 'video_final.mp4'
}

// episodios-e-documento · D8 · Ordens (1..num_cenas) por episódio: números distintos de `cenas.episodio`
// (cena sem linha no banco conta no episódio 1) unidos aos da tabela `episodios`. Multi = mais de um.
export function agrupar_episodios(
  banco: DatabaseSync,
  projeto_id: string,
  num_cenas: number,
): { por_episodio: Map<number, number[]>; multi: boolean } {
  const linhas = banco.prepare('SELECT ordem, episodio FROM cenas WHERE projeto_id = ?').all(projeto_id) as Array<{ ordem: number; episodio: number }>
  const ep_da_ordem = new Map(linhas.map((l) => [l.ordem, l.episodio]))
  const tabela = banco.prepare('SELECT numero FROM episodios WHERE projeto_id = ?').all(projeto_id) as Array<{ numero: number }>
  const por_episodio = new Map<number, number[]>()
  for (let ordem = 1; ordem <= num_cenas; ordem++) {
    const ep = ep_da_ordem.get(ordem) ?? 1
    por_episodio.set(ep, [...(por_episodio.get(ep) ?? []), ordem])
  }
  for (const { numero } of tabela) if (!por_episodio.has(numero)) por_episodio.set(numero, [])
  if (por_episodio.size === 0) por_episodio.set(1, [])
  const ordenado = new Map([...por_episodio].sort((a, b) => a[0] - b[0]))
  return { por_episodio: ordenado, multi: ordenado.size > 1 }
}

// `arquivo` e `cenas` são os do episódio pedido (padrão: `video_final.mp4` e as cenas dadas).
export function estado_final(pasta: string, cenas: Array<{ ordem: number }>, arquivo: string = 'video_final.mp4'): EstadoFinal {
  const caminho_final = path.join(pasta, arquivo)
  if (!existsSync(caminho_final)) {
    return { presente: false, desatualizado: false, mtime_ms: null, tamanho_bytes: null, legenda_srt: null, legenda_vtt: null, audio: null }
  }
  const info = statSync(caminho_final)
  const base = arquivo.replace(/\.mp4$/, '')
  const ao_lado = (ext: string): string | null => (existsSync(path.join(pasta, base + ext)) ? base + ext : null)
  let mais_novo = 0
  for (const cena of cenas) {
    for (const arquivo of ['video.mp4', 'audio.wav']) {
      const caminho = path.join(pasta, `cena_${cena.ordem}`, arquivo)
      if (existsSync(caminho)) mais_novo = Math.max(mais_novo, statSync(caminho).mtimeMs)
    }
  }
  return {
    presente: true,
    desatualizado: info.mtimeMs <= mais_novo,
    mtime_ms: info.mtimeMs,
    tamanho_bytes: info.size,
    legenda_srt: ao_lado('.srt'),
    legenda_vtt: ao_lado('.vtt'),
    audio: ao_lado('.m4a'),
  }
}

// D6: texto do 422 (e do erro do job) a partir da lista de faltas.
export function mensagem_problemas(problemas: ProblemaContrato[]): { erro: string; sugestao: string } {
  const itens = problemas.map((p) => `${p.campo}: ${p.mensagem}`).join('; ')
  return {
    erro: `A montagem não pode começar, faltam arquivos (${itens}).`,
    sugestao: 'Renderize o vídeo e sintetize a voz das cenas indicadas e acione "Exportar MP4" de novo.',
  }
}

// Cenas a validar a partir dos parâmetros do job; sem lista (jobs antigos), assume 1..N sem fala.
export function cenas_do_job(cenas: CenaMontagem[] | undefined, num_cenas: number): CenaMontagem[] {
  if (cenas) return cenas
  return Array.from({ length: num_cenas }, (_, i) => ({ ordem: i + 1, texto_fala: '', descricao: '' }))
}

// D13: sonda com cache em memória por caminho + `mtimeMs` (o vídeo refeito muda o mtime e invalida).
// Só guarda duração válida; `null` (sonda ausente ou falha) é tentado de novo na próxima leitura.
export function criar_sonda_com_cache(sondar: FuncaoSondar | undefined): FuncaoSondar {
  const cache = new Map<string, { mtime_ms: number; duracao_s: number }>()
  return async (arquivo, signal) => {
    if (!sondar) return null
    let mtime_ms: number
    try {
      mtime_ms = statSync(arquivo).mtimeMs
    } catch {
      return null
    }
    const guardado = cache.get(arquivo)
    if (guardado && guardado.mtime_ms === mtime_ms) return guardado.duracao_s
    const duracao_s = await sondar(arquivo, signal)
    if (duracao_s !== null && Number.isFinite(duracao_s)) cache.set(arquivo, { mtime_ms, duracao_s })
    return duracao_s
  }
}
