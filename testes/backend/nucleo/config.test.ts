// endurecer-app · 1.1 · Config central (D8).
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { carregar_config, config_padrao } from '../../../backend/nucleo/config'

describe('carregar_config', () => {
  it('padrões de dev com ambiente vazio', () => {
    const cwd = path.resolve('repo_ficticio')
    const c = carregar_config({}, cwd)
    expect(c.dir_ferramentas).toBe(path.join(cwd, 'ferramentas'))
    expect(c.caminho_python).toBe(path.join(cwd, 'ferramentas', 'python', 'python.exe'))
    expect(c.porta_api).toBe(8787)
    expect(c.token).toBeNull()
    expect(c.url_ollama).toContain(':11434')
    expect(c.url_comfyui).toContain(':8188')
    expect(c.dir_migrations).toBe(path.join(cwd, 'banco', 'migrations'))
    expect(c.dir_vozes_padrao).toBe(path.join(cwd, 'banco', 'vozes_padrao'))
    expect(c.workspace_padrao).toBe(path.join(cwd, 'GangoyVideosWorkspace'))
    expect(c.dir_dados).toBe(path.join(cwd, 'dados'))
  })

  it('GANGOY_DIR_VOZES_PADRAO vence o padrão', () => {
    const dir = path.resolve('minhas_vozes')
    expect(carregar_config({ GANGOY_DIR_VOZES_PADRAO: dir }, path.resolve('x')).dir_vozes_padrao).toBe(dir)
  })

  it('GANGOY_DIR_DADOS vence o padrão', () => {
    const dir = path.resolve('meus_dados')
    expect(carregar_config({ GANGOY_DIR_DADOS: dir }, path.resolve('x')).dir_dados).toBe(dir)
  })

  it('app instalado: GANGOY_RAIZ_APP vence o diretório atual', () => {
    const raiz = path.resolve('instalado')
    const c = carregar_config({ GANGOY_RAIZ_APP: raiz }, path.resolve('outro_cwd'))
    expect(c.raiz_app).toBe(raiz)
    expect(c.dir_ferramentas).toBe(path.join(raiz, 'ferramentas'))
    expect(c.caminho_python).toBe(path.join(raiz, 'ferramentas', 'python', 'python.exe'))
  })

  it('origens e token vêm do ambiente', () => {
    const c = carregar_config({ GANGOY_ORIGENS: 'app://gangoy', GANGOY_TOKEN: 'abc' }, process.cwd())
    expect(c.origens_permitidas).toEqual(['app://gangoy'])
    expect(c.token).toBe('abc')
  })
})

describe('config_padrao', () => {
  it('devolve o mesmo objeto em duas chamadas', () => {
    expect(config_padrao()).toBe(config_padrao())
  })
})
