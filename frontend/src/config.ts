// Configuração única do frontend (D8): base da API local.
export const API_BASE = 'http://127.0.0.1:8787'

// endurecer-app · 4.1 (D5) · Token de sessão da API: ponte do Electron, depois meta tag
// (injetada só pelo dev server), depois vazio (sem token o cliente se comporta como antes).
export function obter_token(): string {
  // `globalThis` (e não `window`/`document` direto) porque este arquivo também entra no tsconfig do node.
  const g = globalThis as unknown as {
    window?: { gangoy?: { token?: string } }
    document?: { querySelector(seletor: string): { getAttribute(nome: string): string | null } | null }
  }
  const ponte = g.window?.gangoy?.token
  if (ponte) return ponte
  const meta = g.document?.querySelector('meta[name="gangoy-token"]')
  return meta?.getAttribute('content') ?? ''
}
