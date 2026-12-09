// Modelo local de edição do plano: episódios em edição e montagem do PlanoEdicao.
import type { EpisodioApi, PlanoEdicao } from '@/api'

export interface EpisodioLocal {
  chave: number
  origem: number | null // número do episódio na listagem (null = acrescentado agora)
  titulo: string
  resumo: string
  momentos: string // um por linha
}

let proxima_chave = 0
export const nova_chave = (): number => proxima_chave++

export function episodios_locais(episodios: EpisodioApi[]): EpisodioLocal[] {
  return episodios.map((e) => ({
    chave: nova_chave(),
    origem: e.numero,
    titulo: e.titulo,
    resumo: e.resumo,
    momentos: (e.momentos ?? []).join('\n'),
  }))
}

// Só o conteúdo do plano re-sincroniza: a listagem atualizada (estado, cenas) não apaga as edições.
export function assinatura_do_plano(enredo: string, episodios: EpisodioApi[]): string {
  return JSON.stringify([enredo, episodios.map((e) => [e.titulo, e.resumo, e.momentos ?? []])])
}

export function linhas(texto: string): string[] {
  return texto.split('\n').map((l) => l.trim()).filter((l) => l !== '')
}

export function montar_plano(
  enredo: string,
  lista: Array<{ titulo: string; resumo: string; momentos: string }>,
  com_documento: boolean,
): PlanoEdicao {
  return {
    enredo,
    episodios: lista.map((e, i) => ({
      numero: i + 1,
      titulo: e.titulo.trim(),
      resumo: e.resumo.trim(),
      ...(com_documento ? {} : { momentos: linhas(e.momentos) }),
    })),
  }
}

export function plano_valido(lista: EpisodioLocal[], com_documento: boolean): boolean {
  return (
    lista.length > 0 &&
    lista.every((e) => e.titulo.trim() !== '' && e.resumo.trim() !== '' && (com_documento || linhas(e.momentos).length > 0))
  )
}
