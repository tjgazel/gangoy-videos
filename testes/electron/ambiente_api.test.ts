// endurecer-app · 5.5 · Ambiente e diretório da API iniciada pelo Electron (D9, D12).
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { deve_subir_api, montar_ambiente_api } from '../../electron/main/ambiente_api'

const EXE = path.join('C:', 'Inst', 'Gangoy', 'Gangoy Videos.exe')
const RECURSOS = path.join('C:', 'Inst', 'Gangoy', 'resources')
const DOCUMENTOS = path.join('C:', 'Usuarios', 'eu', 'Documents')
const CWD = path.join('D:', 'Projetos', 'gangoy')

describe('deve_subir_api', () => {
  it('sobe empacotado ou com GANGOY_SUBIR_API=1; em dev não', () => {
    expect(deve_subir_api(true, {})).toBe(true)
    expect(deve_subir_api(false, { GANGOY_SUBIR_API: '1' })).toBe(true)
    expect(deve_subir_api(false, {})).toBe(false)
    expect(deve_subir_api(false, { GANGOY_SUBIR_API: '0' })).toBe(false)
  })
})

describe('montar_ambiente_api', () => {
  it('empacotado: raiz na pasta do exe, migrations em resources e workspace em Documentos', () => {
    const r = montar_ambiente_api({
      empacotado: true,
      env: { PATH: 'x', GANGOY_ORIGENS: 'http://mal' },
      caminho_exe: EXE,
      cwd: CWD,
      dir_recursos: RECURSOS,
      dir_documentos: DOCUMENTOS,
      token: 'tok',
    })
    const raiz = path.dirname(EXE)
    expect(r.cwd).toBe(raiz)
    expect(r.env).toMatchObject({
      PATH: 'x',
      GANGOY_TOKEN: 'tok',
      GANGOY_RAIZ_APP: raiz,
      GANGOY_DIR_MIGRATIONS: path.join(RECURSOS, 'banco', 'migrations'),
      GANGOY_DIR_VOZES_PADRAO: path.join(RECURSOS, 'banco', 'vozes_padrao'),
      GANGOY_WORKSPACE_PADRAO: path.join(DOCUMENTOS, 'GangoyVideosWorkspace'),
      GANGOY_ORIGENS: 'app://gangoy',
    })
  })

  it('GANGOY_SUBIR_API: raiz no cwd e migrations/workspace pelo padrão do Config', () => {
    const r = montar_ambiente_api({
      empacotado: false,
      env: {
        GANGOY_SUBIR_API: '1',
        GANGOY_DIR_MIGRATIONS: 'velho',
        GANGOY_DIR_VOZES_PADRAO: 'velho',
        GANGOY_WORKSPACE_PADRAO: 'velho',
      },
      caminho_exe: EXE,
      cwd: CWD,
      dir_recursos: RECURSOS,
      dir_documentos: DOCUMENTOS,
      token: 'tok',
    })
    expect(r.cwd).toBe(CWD)
    expect(r.env.GANGOY_RAIZ_APP).toBe(CWD)
    expect(r.env.GANGOY_TOKEN).toBe('tok')
    expect(r.env.GANGOY_ORIGENS).toBe('app://gangoy')
    expect(r.env.GANGOY_DIR_MIGRATIONS).toBeUndefined()
    expect(r.env.GANGOY_DIR_VOZES_PADRAO).toBeUndefined()
    expect(r.env.GANGOY_WORKSPACE_PADRAO).toBeUndefined()
  })
})
