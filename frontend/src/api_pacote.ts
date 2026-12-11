// pacote-publicacao · 6.1 · Cliente do pacote de publicação do episódio (títulos, promessa, capa, descrição e tags).
import type { PedidoAtualizarPacote, RespostaPacote } from '@compartilhado/contratos/pacote'
import { request, url_midia, type JobsEnfileirados } from './api'

export type ModoCapa = 'imagem' | 'texto'
/** Resposta de `aprovar`: o pacote como no GET e os jobs enfileirados (o bloco 1 das cenas, quando vale). */
export type RespostaAprovarPacote = RespostaPacote & JobsEnfileirados

const base = (projeto_id: string, n: number) => `/api/projetos/${encodeURIComponent(projeto_id)}/episodios/${n}/pacote`
const json = (corpo: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(corpo),
})

export const ler_pacote = (projeto_id: string, n: number): Promise<RespostaPacote> => request(base(projeto_id, n))

export const salvar_pacote = (projeto_id: string, n: number, campos: PedidoAtualizarPacote): Promise<RespostaPacote> =>
  request(base(projeto_id, n), { ...json(campos), method: 'PUT' })

export const gerar_pacote = (projeto_id: string, n: number, instrucao?: string): Promise<JobsEnfileirados> =>
  request(`${base(projeto_id, n)}/gerar`, json(instrucao?.trim() ? { instrucao: instrucao.trim() } : {}))

export const aprovar_pacote = (projeto_id: string, n: number): Promise<RespostaAprovarPacote> =>
  request(`${base(projeto_id, n)}/aprovar`, { method: 'POST' })

export const pedir_capa = (projeto_id: string, n: number, modo: ModoCapa, nova_versao = false): Promise<JobsEnfileirados> =>
  request(`${base(projeto_id, n)}/capa`, json({ modo, nova_versao }))

export const pedir_descricao = (projeto_id: string, n: number): Promise<JobsEnfileirados> =>
  request(`${base(projeto_id, n)}/descricao`, { method: 'POST' })

/** URL da capa composta pela rota de mídia (`episodio_<n>/capa.jpg`); `versao` força recarregar a imagem gerada de novo. */
export const url_capa = (projeto_id: string, n: number, versao?: number | string | null): string =>
  url_midia(projeto_id, `episodio_${n}/capa.jpg`, versao)
