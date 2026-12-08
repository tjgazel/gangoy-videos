// F0 · T-1 · Processo principal do Electron: cria a janela e carrega o renderer.
import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell, utilityProcess } from 'electron'
import path from 'node:path'
import { abrir_pasta_validada } from './abrir_pasta'
import { deve_subir_api, montar_ambiente_api } from './ambiente_api'
import { parar_api, subir_api, type FilhoApi } from './processo_api'
import { ESQUEMAS_PRIVILEGIADOS, ORIGEM_APP, registrar_protocolo_app } from './protocolo_app'
import { token_da_execucao } from './sessao'

// `--no-sandbox` é mantido como redutor de risco ao criar a janela (evita uma classe
// de falha do processo de render em ambientes restritos). A causa raiz do crash
// c0000005 deste repositório NÃO era a sandbox: era uma ACL anômala (ACE de DENY para
// "Todos" + um SID de "capability") herdada em node_modules\electron\dist — corrigida
// rodando o binário de uma instalação limpa. A aplicação roda em 127.0.0.1 com
// contextIsolation ativo e sem nodeIntegration, então manter a sandbox desligada não
// abre superfície nova.
app.commandLine.appendSwitch('no-sandbox')

// endurecer-app · 5.5 (D9): o main sobe a API no app empacotado ou com `GANGOY_SUBIR_API=1`.
const subir_api_aqui = deve_subir_api(app.isPackaged, process.env)

// endurecer-app · 5.5 (D4): o esquema `app://` precisa ser privilegiado antes do `ready`.
protocol.registerSchemesAsPrivileged(ESQUEMAS_PRIVILEGIADOS)

// endurecer-app · 4.3 (D5): token de sessão da execução, entregue ao preload por `sessao:token`.
// Quando o main sobe a API, o token é sempre novo (a API recebe o mesmo pelo ambiente).
const token_sessao = token_da_execucao(process.env, subir_api_aqui)

// Processo da API iniciado por este main (só quando `subir_api_aqui`).
let filho_api: FilhoApi | null = null

function registrar_token_sessao(): void {
  ipcMain.on('sessao:token', (evento) => {
    evento.returnValue = token_sessao
  })
}

function criar_janela(): void {
  const janela = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'Gangoy Vídeos',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  // electron-vite 5 expõe a URL do dev server em ELECTRON_RENDERER_URL; versões
  // anteriores usavam VITE_DEV_SERVER_URL (mantemos como fallback).
  const dev_url = process.env.ELECTRON_RENDERER_URL || process.env.VITE_DEV_SERVER_URL
  if (subir_api_aqui) {
    // D4: renderer empacotado pela origem única `app://gangoy`, a que a API aceita.
    void janela.loadURL(`${ORIGEM_APP}/index.html`)
  } else if (dev_url) {
    void janela.loadURL(dev_url)
  } else {
    void janela.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  // Links externos abrem no navegador padrão — o app mantém o processo local fechado.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })
}

// T-7 (C-2): a tela de primeiro uso pede o seletor de pastas do SO aqui; o renderer
// só recebe o caminho escolhido, sem acesso direto a Node.
function registrar_escolha_pasta(): void {
  ipcMain.handle('workspace:escolher-pasta', async (evento) => {
    const opcoes = {
      title: 'Escolha o local do workspace',
      properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[],
    }
    const janela = BrowserWindow.fromWebContents(evento.sender)
    const r = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
    return r.canceled ? null : (r.filePaths[0] ?? null)
  })
}

// voz-e-montagem-na-tela · 5.2 (D14): abre a pasta de um arquivo gerado no explorador do SO.
// O main obtém o workspace da API sozinho e só abre caminhos dentro dele.
function registrar_abrir_pasta(): void {
  ipcMain.handle('abrir_pasta', (_evento, caminho: unknown) =>
    abrir_pasta_validada(typeof caminho === 'string' ? caminho : '', {
      fetch: (url, init) => fetch(url, init),
      token: token_sessao,
      abrir: (pasta) => shell.openPath(pasta),
    }),
  )
}

// endurecer-app · 5.5 (D9): sobe a API como `utilityProcess` e espera `pronta` antes da janela.
// Em erro, mostra o motivo em pt-BR e sai. Devolve `false` se o app vai sair.
async function iniciar_api(): Promise<boolean> {
  registrar_protocolo_app(path.join(__dirname, '../renderer'), { protocol, net })
  const { env, cwd } = montar_ambiente_api({
    empacotado: app.isPackaged,
    env: process.env,
    caminho_exe: app.getPath('exe'),
    cwd: process.cwd(),
    dir_recursos: process.resourcesPath,
    dir_documentos: app.getPath('documents'),
    token: token_sessao,
  })
  try {
    // migrar-workspace · D7 · Depois de um reinício (saída 75), `parar_api` precisa do filho novo.
    filho_api = await subir_api({
      fork: utilityProcess.fork,
      caminho: path.join(__dirname, 'api.js'),
      env,
      cwd,
      ao_reiniciar: (novo) => { filho_api = novo },
    })
    return true
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro)
    dialog.showErrorBox('Gangoy Vídeos', `Não foi possível iniciar o Gangoy Vídeos.\n\n${mensagem}`)
    app.quit()
    return false
  }
}

// endurecer-app · 5.5 (D10): na saída, segura o quit uma vez, para a API (até 10 s, depois
// `kill`) e sai de novo. `parando` evita pedir a parada duas vezes.
let parando = false
app.on('before-quit', (evento) => {
  const filho = filho_api
  if (!filho) return
  evento.preventDefault()
  if (parando) return
  parando = true
  void parar_api(filho).finally(() => {
    filho_api = null
    app.quit()
  })
})

app.whenReady().then(async () => {
  registrar_escolha_pasta()
  registrar_abrir_pasta()
  registrar_token_sessao()
  if (subir_api_aqui && !(await iniciar_api())) return
  criar_janela()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) criar_janela()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
