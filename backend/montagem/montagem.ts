// voz-e-montagem-na-tela · Regras puras da montagem (D5, D6, D12): sem ffmpeg e sem banco,
// só leitura do sistema de arquivos. Usadas pela rota de export, pelo job e pelo estado.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { esquema_linha_do_tempo, type LinhaDoTempo } from '../../compartilhado/contratos/linha_do_tempo'
import type { ProblemaContrato } from '../nucleo/validar'
import type { FuncaoSondar } from '../nucleo/executar_ffmpeg'

export interface CenaMontagem {
  ordem: number
  texto_fala: string | null
  descricao: string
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

// Marca da linha do tempo usada num export: hash do conteúdo (já normalizado pelo esquema, para a ordem das chaves não importar). Vai no `.json` do final e é comparada com a linha atual.
export function marca_linha(linha: LinhaDoTempo): string {
  return createHash('sha256').update(JSON.stringify(esquema_linha_do_tempo.parse(linha))).digest('hex').slice(0, 16)
}

// D5: a cena exige audio.wav quando o texto falado (mesma regra do job de voz) não é vazio.
export function audio_exigido(cena: Pick<CenaMontagem, 'texto_fala' | 'descricao'>): boolean {
  const texto = cena.texto_fala ?? cena.descricao
  return texto.trim() !== ''
}

// narracao-primeiro · 6.4 · D6 · Faltas dos arquivos que a linha do tempo cita (narração, imagem ou vídeo de cada
// cena), na ordem das trilhas, sem repetir. `campo` é a pasta da cena (`cena_2`) e `mensagem` o arquivo (`sem audio.wav`).
export function validar_arquivos_linha(pasta: string, linha: LinhaDoTempo): ProblemaContrato[] {
  const citados = new Set<string>()
  for (const trilha of linha.trilhas) {
    if (trilha.tipo === 'narracao') trilha.itens.forEach((i) => citados.add(i.arquivo))
    if (trilha.tipo === 'cenas') {
      for (const i of trilha.itens) if (i.visual.tipo !== 'espera') citados.add(i.visual.arquivo)
    }
  }
  const problemas: ProblemaContrato[] = []
  for (const arquivo of citados) {
    if (existsSync(path.join(pasta, arquivo))) continue
    const partes = arquivo.split('/')
    problemas.push(
      partes.length > 1
        ? { campo: partes[0], mensagem: `sem ${partes.slice(1).join('/')}` }
        : { campo: 'arquivo', mensagem: `sem ${arquivo}` },
    )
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

// Linha do tempo atual do episódio, no que importa para saber se o final ficou para trás.
export interface LinhaParaFinal {
  // Hash do conteúdo gravado (`marca_linha`).
  marca: string
  // Quando foi gravada (montada ou ajustada); só vale para finais antigos, sem marca no `.json`.
  atualizada_ms: number
  // As cenas mudaram depois da montagem (voz ressintetizada etc.): a linha gravada já não reflete o estado.
  desatualizada: boolean
}

function marca_do_final(pasta: string, arquivo: string): string | null {
  try {
    const m = JSON.parse(readFileSync(path.join(pasta, arquivo.replace(/\.mp4$/, '.json')), 'utf8')) as { linha_marca?: unknown }
    return typeof m.linha_marca === 'string' ? m.linha_marca : null
  } catch {
    return null
  }
}

// `arquivo` e `cenas` são os do episódio pedido (padrão: `video_final.mp4` e as cenas dadas).
// `linha` troca a regra antiga (mtime de video.mp4/audio.wav das cenas). Critério único do "final desatualizado":
// o final guarda a marca da linha do tempo que ele usou (`linha_marca` no `.json`); está desatualizado se a linha
// atual tem outra marca (remontada ou ajustada depois do pedido do export) ou se a linha gravada já está
// desatualizada. Final antigo, sem marca, cai na regra "linha gravada depois do final". `null` = sem linha do tempo.
// Quem tem banco e projeto em mãos usa `estado_final_episodio`.
export function estado_final(
  pasta: string,
  cenas: Array<{ ordem: number }>,
  arquivo: string = 'video_final.mp4',
  linha?: LinhaParaFinal | null,
): EstadoFinal {
  const caminho_final = path.join(pasta, arquivo)
  if (!existsSync(caminho_final)) {
    return { presente: false, desatualizado: false, mtime_ms: null, tamanho_bytes: null, legenda_srt: null, legenda_vtt: null, audio: null }
  }
  const info = statSync(caminho_final)
  const base = arquivo.replace(/\.mp4$/, '')
  const ao_lado = (ext: string): string | null => (existsSync(path.join(pasta, base + ext)) ? base + ext : null)
  let desatualizado: boolean
  if (linha === undefined) {
    let mais_novo = 0
    for (const cena of cenas) {
      for (const nome of ['video.mp4', 'audio.wav']) {
        const caminho = path.join(pasta, `cena_${cena.ordem}`, nome)
        if (existsSync(caminho)) mais_novo = Math.max(mais_novo, statSync(caminho).mtimeMs)
      }
    }
    desatualizado = info.mtimeMs <= mais_novo
  } else if (linha === null) {
    desatualizado = false
  } else {
    const marca = marca_do_final(pasta, arquivo)
    desatualizado = linha.desatualizada || (marca !== null ? marca !== linha.marca : info.mtimeMs <= linha.atualizada_ms)
  }
  return {
    presente: true,
    desatualizado,
    mtime_ms: info.mtimeMs,
    tamanho_bytes: info.size,
    legenda_srt: ao_lado('.srt'),
    legenda_vtt: ao_lado('.vtt'),
    audio: ao_lado('.m4a'),
  }
}

// Linha do tempo gravada do episódio: marca do conteúdo, duração e quando foi gravada; null = não há.
export function ler_linha_gravada(banco: DatabaseSync, projeto_id: string, episodio: number): { marca: string; duracao_s: number | null; atualizada_ms: number } | null {
  const l = banco.prepare('SELECT conteudo, atualizada_em FROM linhas_do_tempo WHERE projeto_id = ? AND episodio = ?').get(projeto_id, episodio) as
    | { conteudo: string; atualizada_em: number }
    | undefined
  if (!l) return null
  const atualizada_ms = Number(l.atualizada_em)
  try {
    const linha = esquema_linha_do_tempo.parse(JSON.parse(l.conteudo))
    return { marca: marca_linha(linha), duracao_s: linha.duracao_s, atualizada_ms }
  } catch {
    // Conteúdo ilegível: a marca vem do texto bruto (qualquer mudança ainda desatualiza o final).
    return { marca: createHash('sha256').update(l.conteudo).digest('hex').slice(0, 16), duracao_s: null, atualizada_ms }
  }
}

// O estado do final de um episódio, pelo critério único (`estado_final` com a linha gravada). Usado pela rota
// /montagem, pelo cabeçalho/kanban dos episódios e pela etapa de montagem. `linha_desatualizada`: o resultado de
// `ler_linha_do_tempo(...).desatualizada` quando o chamador pode calculá-lo.
export function estado_final_episodio(
  banco: DatabaseSync,
  pasta: string,
  projeto_id: string,
  episodio: number,
  ordens: number[],
  multi: boolean,
  linha_desatualizada = false,
): EstadoFinal {
  const gravada = ler_linha_gravada(banco, projeto_id, episodio)
  return estado_final(
    pasta,
    ordens.map((ordem) => ({ ordem })),
    arquivo_final(episodio, multi),
    gravada ? { marca: gravada.marca, atualizada_ms: gravada.atualizada_ms, desatualizada: linha_desatualizada } : null,
  )
}

// D6: texto do 422 (e do erro do job) a partir da lista de faltas.
export function mensagem_problemas(problemas: ProblemaContrato[]): { erro: string; sugestao: string } {
  const itens = problemas.map((p) => `${p.campo}: ${p.mensagem}`).join('; ')
  return {
    erro: `A exportação não pode começar, faltam arquivos (${itens}).`,
    sugestao: 'Gere a voz e a imagem das cenas indicadas, monte a linha do tempo de novo e acione "Exportar" outra vez.',
  }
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
