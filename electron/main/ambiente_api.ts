// endurecer-app · 5.5 · Ambiente e diretório da API iniciada pelo Electron (D9, D12).
// Pura e sem importar `electron`: o main injeta `app.isPackaged`, `app.getPath(...)` e `process.resourcesPath`.
import path from 'node:path'
import { ORIGEM_APP } from './protocolo_app'

type Ambiente = Record<string, string | undefined>

// O main sobe a API no app empacotado ou, para testar com `npm run preview`, com `GANGOY_SUBIR_API=1`.
export function deve_subir_api(empacotado: boolean, env: Ambiente): boolean {
  return empacotado || env.GANGOY_SUBIR_API === '1'
}

export interface EntradaAmbienteApi {
  empacotado: boolean
  env: Ambiente
  caminho_exe: string
  cwd: string
  dir_recursos: string
  dir_documentos: string
  token: string
}

export interface AmbienteApi {
  env: Ambiente
  cwd: string
}

// Empacotado: raiz = pasta do exe, migrations em `resources/banco/migrations` e workspace padrão
// em `Documentos/GangoyVideosWorkspace` (fora da instalação). Com `GANGOY_SUBIR_API`: raiz = `cwd`
// e migrations/workspace ficam com o padrão do `Config` (a partir da raiz).
export function montar_ambiente_api(e: EntradaAmbienteApi): AmbienteApi {
  const raiz = e.empacotado ? path.dirname(e.caminho_exe) : e.cwd
  const env: Ambiente = { ...e.env }
  delete env.GANGOY_DIR_MIGRATIONS
  delete env.GANGOY_DIR_VOZES_PADRAO
  delete env.GANGOY_WORKSPACE_PADRAO
  delete env.GANGOY_DIR_VIDEO_BUNDLE
  env.GANGOY_TOKEN = e.token
  env.GANGOY_RAIZ_APP = raiz
  env.GANGOY_ORIGENS = ORIGEM_APP
  if (e.empacotado) {
    env.GANGOY_DIR_MIGRATIONS = path.join(e.dir_recursos, 'banco', 'migrations')
    env.GANGOY_DIR_VOZES_PADRAO = path.join(e.dir_recursos, 'banco', 'vozes_padrao')
    env.GANGOY_WORKSPACE_PADRAO = path.join(e.dir_documentos, 'GangoyVideosWorkspace')
    // Bundle do Remotion pronto (extraResources); em dev a API chama bundle() uma vez (D5).
    env.GANGOY_DIR_VIDEO_BUNDLE = path.join(e.dir_recursos, 'video-bundle')
  }
  return { env, cwd: raiz }
}
