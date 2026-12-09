// voz-e-montagem-na-tela · 5.1/5.2 · Abrir pasta restrita ao workspace (D14).
// Sem importar `electron`: testável em node. O main injeta `shell.openPath` em `abrir`.
import path from 'node:path'

export type ResultadoValidacao = { ok: true; pasta: string } | { ok: false; erro: string }
export type ResultadoAbrir = { ok: boolean; erro?: string }

const URL_WORKSPACE = 'http://127.0.0.1:8787/api/workspace'

// Valida que `caminho` está dentro de `workspace`; arquivo vira o `dirname`.
export function validar_caminho_workspace(
  caminho: string,
  workspace: string,
  plataforma: NodeJS.Platform = process.platform,
): ResultadoValidacao {
  const p = plataforma === 'win32' ? path.win32 : path.posix
  if (typeof caminho !== 'string' || !p.isAbsolute(caminho)) return { ok: false, erro: 'O caminho precisa ser absoluto.' }
  const alvo = p.resolve(caminho)
  const raiz = p.resolve(workspace)
  const norm = (s: string) => (plataforma === 'win32' ? s.toLowerCase() : s)
  const rel = p.relative(norm(raiz), norm(alvo))
  if (rel === '..' || rel.startsWith('..' + p.sep) || p.isAbsolute(rel)) {
    return { ok: false, erro: 'O caminho está fora do workspace.' }
  }
  // Arquivo (com extensão) vira a pasta que o contém; pasta fica como está.
  const pasta = p.extname(alvo) ? p.dirname(alvo) : alvo
  return { ok: true, pasta }
}

export interface DepsAbrirPasta {
  fetch: (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>
  // `shell.openPath` devolve '' em sucesso ou a mensagem de erro.
  abrir: (pasta: string) => Promise<string>
  plataforma?: NodeJS.Platform
  // endurecer-app · 3.3: a API exige o token de sessão também do main.
  token: string
}

// O main busca o workspace sozinho na API (não confia no renderer) e só então abre.
export async function abrir_pasta_validada(caminho: string, deps: DepsAbrirPasta): Promise<ResultadoAbrir> {
  let workspace: string | null = null
  try {
    const resp = await deps.fetch(URL_WORKSPACE, { headers: { 'X-Gangoy-Token': deps.token } })
    if (resp.ok) workspace = ((await resp.json()) as { caminho?: string | null }).caminho ?? null
  } catch {
    workspace = null
  }
  if (!workspace) return { ok: false, erro: 'Não foi possível obter o workspace.' }
  const v = validar_caminho_workspace(caminho, workspace, deps.plataforma)
  if (!v.ok) return { ok: false, erro: v.erro }
  const erro = await deps.abrir(v.pasta)
  return erro ? { ok: false, erro } : { ok: true }
}
