// F0 · T-6 · Preload mínimo: expõe informações estáticas, sem abrir o Node ao renderer.
// T-7 · Estende a ponte com o seletor de pastas do SO (o main é quem abre o diálogo).
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('gangoy', {
  versaoElectron: process.versions.electron,
  plataforma: process.platform,
  // endurecer-app · 4.3 (D5): token de sessão da API, lido de forma síncrona do main.
  token: ipcRenderer.sendSync('sessao:token') as string,
  // T-7 (C-2): seletor de pastas nativo do sistema — retorna o caminho escolhido
  // ou `null` quando o usuário cancela.
  escolherPastaWorkspace: (): Promise<string | null> => ipcRenderer.invoke('workspace:escolher-pasta'),
  // voz-e-montagem-na-tela · 5.2 (D14): abre a pasta do arquivo no explorador; o main
  // só aceita caminhos dentro do workspace.
  abrir_pasta: (caminho: string): Promise<{ ok: boolean; erro?: string }> => ipcRenderer.invoke('abrir_pasta', caminho),
})
