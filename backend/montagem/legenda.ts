// episodio-editavel · 3.1 · Legendas pelo tempo real das cenas (design D6).
// narracao-primeiro · 6.4 · `legendas_da_trilha` converte os blocos da trilha `legenda` da linha do tempo (export .srt/.vtt).
// Funções puras, sem I/O. `montar_legendas` quebra a fala em blocos de até 2 linhas de 42 caracteres
// (por frase, depois por palavra) e divide o tempo disponível pelo número de caracteres de cada bloco.
// `para_srt` e `para_vtt` só formatam o resultado.

import type { ItemLegenda } from '../../compartilhado/contratos/linha_do_tempo'

export interface CenaLegenda { inicio_s: number; duracao_audio_s: number; duracao_clipe_s: number; texto: string | null }
export interface Legenda { inicio_s: number; fim_s: number; linhas: string[] }

const LIMITE_LINHA = 42

function normalizar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim()
}

// Uma linha cabe se tiver até 42 caracteres ou for uma palavra só (palavra longa não é cortada).
function linha_valida(palavras: string[]): boolean {
  return palavras.length === 1 || palavras.join(' ').length <= LIMITE_LINHA
}

// Distribui as palavras em 1 ou 2 linhas, equilibrando o tamanho. Devolve null se não couberem em 2.
function linhas_do_bloco(palavras: string[]): string[] | null {
  if (linha_valida(palavras)) return [palavras.join(' ')]
  let melhor: string[] | null = null
  let melhor_largura = Infinity
  for (let i = 1; i < palavras.length; i++) {
    const a = palavras.slice(0, i)
    const b = palavras.slice(i)
    if (!linha_valida(a) || !linha_valida(b)) continue
    const largura = Math.max(a.join(' ').length, b.join(' ').length)
    if (largura < melhor_largura) {
      melhor_largura = largura
      melhor = [a.join(' '), b.join(' ')]
    }
  }
  return melhor
}

function cabe(palavras: string[]): boolean {
  return linhas_do_bloco(palavras) !== null
}

// Frases terminam em . ! ? ou … seguidos de espaço (o texto já vem normalizado).
function frases(texto: string): string[][] {
  return texto.split(/(?<=[.!?…]) /).map((f) => f.split(' ').filter((p) => p.length > 0))
}

// Junta frases enquanto couberem num bloco; a frase que não cabe inteira é quebrada por palavras.
function blocos_de_palavras(texto: string): string[][] {
  const blocos: string[][] = []
  let atual: string[] = []
  for (const frase of frases(texto)) {
    const junto = [...atual, ...frase]
    if (atual.length > 0 && cabe(junto)) { atual = junto; continue }
    if (atual.length > 0) { blocos.push(atual); atual = [] }
    if (cabe(frase)) { atual = frase; continue }
    for (const palavra of frase) {
      const candidato = [...atual, palavra]
      if (cabe(candidato)) {
        atual = candidato
      } else {
        blocos.push(atual)
        atual = [palavra]
      }
    }
  }
  if (atual.length > 0) blocos.push(atual)
  return blocos
}

// Tempo disponível da fala: o menor entre áudio e clipe, a partir do início do clipe.
export function montar_legendas(cenas: CenaLegenda[]): Legenda[] {
  const legendas: Legenda[] = []
  for (const cena of cenas) {
    const texto = cena.texto === null ? '' : normalizar(cena.texto)
    if (texto === '') continue
    const tempo = Math.min(cena.duracao_audio_s, cena.duracao_clipe_s)
    if (!Number.isFinite(tempo) || tempo <= 0) continue
    const blocos = blocos_de_palavras(texto)
    const pesos = blocos.map((b) => b.join(' ').length)
    const total = pesos.reduce((soma, p) => soma + p, 0)
    let acumulado = 0
    let inicio = cena.inicio_s
    blocos.forEach((bloco, i) => {
      acumulado += pesos[i]
      const fim = i === blocos.length - 1
        ? cena.inicio_s + tempo
        : cena.inicio_s + (tempo * acumulado) / total
      legendas.push({ inicio_s: inicio, fim_s: fim, linhas: linhas_do_bloco(bloco) ?? [bloco.join(' ')] })
      inicio = fim
    })
  }
  return legendas
}

function dois(n: number, tamanho = 2): string {
  return String(n).padStart(tamanho, '0')
}

// HH:MM:SS<separador>mmm, arredondado ao milissegundo mais próximo.
function formatar_tempo(segundos: number, separador: ',' | '.'): string {
  const ms = Math.round(segundos * 1000)
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  return `${dois(h)}:${dois(m)}:${dois(s)}${separador}${dois(ms % 1000, 3)}`
}

export function para_srt(legendas: Legenda[]): string {
  return legendas
    .map((l, i) => `${i + 1}\n${formatar_tempo(l.inicio_s, ',')} --> ${formatar_tempo(l.fim_s, ',')}\n${l.linhas.join('\n')}\n`)
    .join('\n')
}

export function para_vtt(legendas: Legenda[]): string {
  const corpo = legendas
    .map((l) => `${formatar_tempo(l.inicio_s, '.')} --> ${formatar_tempo(l.fim_s, '.')}\n${l.linhas.join('\n')}\n`)
    .join('\n')
  return `WEBVTT\n\n${corpo}`
}

// Cada bloco da trilha vira uma legenda: do início da primeira palavra ao fim da última.
export function legendas_da_trilha(itens: ItemLegenda[]): Legenda[] {
  return itens.map((item) => {
    const palavras = item.palavras.map((p) => p.texto)
    return {
      inicio_s: item.palavras[0].inicio_s,
      fim_s: item.palavras[item.palavras.length - 1].fim_s,
      linhas: linhas_do_bloco(palavras) ?? [palavras.join(' ')],
    }
  })
}
