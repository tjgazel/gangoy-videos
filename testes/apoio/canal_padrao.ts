// estudio-base · 1.6 · Canal de teste para os testes que criam projeto pela API.
// POST /api/projetos exige canal_id; este helper reaproveita (ou cria) o canal
// "Canal de teste" e devolve o id, com cache por base da API.

export const NOME_CANAL_TESTE = 'Canal de teste'

const cache = new Map<string, Promise<string>>()

async function buscar_ou_criar(base: string, headers: Record<string, string>): Promise<string> {
  const lista = await fetch(`${base}/api/canais`, { headers })
  if (lista.ok) {
    const corpo = (await lista.json()) as { canais?: Array<{ id: string; nome: string }> }
    const achado = corpo.canais?.find((c) => c.nome === NOME_CANAL_TESTE)
    if (achado) return achado.id
  }
  const res = await fetch(`${base}/api/canais`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ nome: NOME_CANAL_TESTE }),
  })
  if (res.status !== 201) throw new Error(`canal_padrao: POST /api/canais → ${res.status} ${await res.text()}`)
  const corpo = (await res.json()) as { canal: { id: string } }
  return corpo.canal.id
}

/** Devolve o id do canal de teste da API em `base` (cria se não existir). */
export function canal_padrao(base: string, headers: Record<string, string> = {}): Promise<string> {
  const chave = base
  let p = cache.get(chave)
  if (!p) {
    p = buscar_ou_criar(base, headers)
    cache.set(chave, p)
    p.catch(() => cache.delete(chave))
  }
  return p
}

/** Esquece o canal em cache (para testes que recriam o banco na mesma base). */
export function esquecer_canal_padrao(base?: string): void {
  if (base === undefined) cache.clear()
  else cache.delete(base)
}
