// Ponte com o processo main (electron/preload/index.ts); ausente quando o app roda em navegador.
interface PonteGangoy {
  escolherPastaWorkspace(): Promise<string | null>
  // voz-e-montagem-na-tela · 5.2: ausente fora do Electron.
  // endurecer-app · 4.1: token de sessão da API (síncrono); ausente fora do Electron.
  token?: string
  abrir_pasta?(caminho: string): Promise<{ ok: boolean; erro?: string }>
}

interface Window {
  gangoy?: PonteGangoy
}
