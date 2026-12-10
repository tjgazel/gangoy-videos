// narracao-primeiro · 7.1 · Cliente da linha do tempo do episódio (GET/POST/PATCH) e da transcrição das falas.
// Arquivo à parte para não disputar `api.ts`. A resposta é validada pelo contrato compartilhado.
import {
  esquema_resposta_linha_do_tempo,
  type PatchLinhaDoTempo,
  type RespostaLinhaDoTempo,
} from '@compartilhado/contratos/linha_do_tempo'
import { ErroApi, request } from './api'

export type { RespostaLinhaDoTempo, PatchLinhaDoTempo }

// O 422 traz `problemas` como `{ cena_id, numero, motivo }`; vira `{ campo: 'cena_<n>', mensagem }` do ErroApi.
function reformatar(e: unknown): never {
  if (e instanceof ErroApi && e.problemas) {
    e.problemas = (e.problemas as unknown as { numero?: number; motivo?: string; campo?: string; mensagem?: string }[]).map((p) => ({
      campo: p.campo ?? `cena_${p.numero ?? '?'}`,
      mensagem: p.mensagem ?? p.motivo ?? '',
    }))
  }
  throw e
}

function validar(corpo: unknown): RespostaLinhaDoTempo {
  const analise = esquema_resposta_linha_do_tempo.safeParse(corpo)
  if (!analise.success) {
    throw new ErroApi(
      'A resposta da linha do tempo veio fora do formato esperado.',
      undefined,
      'Atualize o app; se o problema continuar, monte a linha do tempo de novo.',
    )
  }
  return analise.data
}

const rota = (projeto_id: string, n: number) =>
  `/api/projetos/${encodeURIComponent(projeto_id)}/episodios/${n}/linha-do-tempo`

// Sem linha do tempo montada (404), devolve null.
export async function obter_linha_do_tempo(projeto_id: string, n: number): Promise<RespostaLinhaDoTempo | null> {
  try {
    return validar(await request<unknown>(rota(projeto_id, n)))
  } catch (e) {
    if (e instanceof ErroApi && e.status === 404) return null
    return reformatar(e)
  }
}

export async function montar_linha_do_tempo(projeto_id: string, n: number): Promise<RespostaLinhaDoTempo> {
  return validar(await request<unknown>(rota(projeto_id, n), { method: 'POST' }).catch(reformatar))
}

export async function ajustar_linha_do_tempo(
  projeto_id: string,
  n: number,
  patch: PatchLinhaDoTempo,
): Promise<RespostaLinhaDoTempo> {
  const corpo = await request<unknown>(rota(projeto_id, n), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }).catch(reformatar)
  return validar(corpo)
}

// POST /api/voz/:id/palavras → 202 { jobs } (um job `transcrever_palavras` por cena com áudio e sem palavras).
export async function transcrever_falas(projeto_id: string): Promise<{ jobs: { id: string; referencia: string }[] }> {
  return request(`/api/voz/${encodeURIComponent(projeto_id)}/palavras`, { method: 'POST' })
}
