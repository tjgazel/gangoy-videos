// Tipos do `token_dev.cjs` (usado pelo `electron.vite.config.ts`).
import type { Plugin } from 'vite'

export declare function gerar_token(): string
export declare function plugin_meta_token(token: string | undefined): Plugin
