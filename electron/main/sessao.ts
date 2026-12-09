// endurecer-app · 4.3 (D5) · Token de sessão da API no processo main. Sem importar `electron`.
import { randomBytes } from 'node:crypto'

export function gerar_token(): string {
  return randomBytes(32).toString('hex')
}

// Dev: o token vem de `GANGOY_TOKEN` (gerado pelo `npm run dev`), igual ao da API e do dev server.
// Empacotado: um token novo a cada execução, entregue à API e ao renderer pelo main.
export function token_da_execucao(env: NodeJS.ProcessEnv, empacotado: boolean): string {
  if (empacotado) return gerar_token()
  if (env.GANGOY_TOKEN) return env.GANGOY_TOKEN
  console.warn('[sessao] GANGOY_TOKEN ausente: token gerado só para o app; a API não vai aceitá-lo. Use `npm run dev`.')
  return gerar_token()
}
