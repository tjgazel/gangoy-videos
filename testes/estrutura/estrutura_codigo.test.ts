// Spec estrutura-codigo (change organizar-backend-electron): onde fica cada parte do código.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..', '..')
const PASTAS_BACKEND = [
  'canais', 'projetos', 'roteiro', 'documento', 'traducao', 'personagens', 'voz', 'midia',
  'montagem', 'referencias', 'modelos', 'comfyui', 'ollama', 'fila', 'sistema', 'ferramentas',
  'provedores', 'nucleo', 'linha_do_tempo', 'radar',
].sort()

const existe = (r: string): boolean => fs.existsSync(path.join(RAIZ, r))
const ler = (r: string): string => fs.readFileSync(path.join(RAIZ, r), 'utf8')

function listar(dir: string): string[] {
  const abs = path.join(RAIZ, dir)
  if (!fs.existsSync(abs)) return []
  const saida: string[] = []
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const r = `${dir}/${e.name}`
    if (e.isDirectory()) saida.push(...listar(r))
    else saida.push(r)
  }
  return saida
}

const subpastas = (dir: string): string[] =>
  fs.existsSync(path.join(RAIZ, dir))
    ? fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()
    : []

const arquivosBackend = listar('backend')

describe('Servidor organizado por funcionalidade', () => {
  it('varredura: todo arquivo está em backend/<pasta>/<arquivo>.ts', () => {
    const fora = arquivosBackend.filter((a) => {
      const partes = a.split('/')
      return partes.length !== 3 || !PASTAS_BACKEND.includes(partes[1]) || !partes[2].endsWith('.ts')
    })
    expect(fora).toEqual([])
    for (const antiga of ['modulos', 'rotas', 'contratos']) expect(existe(`backend/${antiga}`)).toBe(false)
  })

  it('pasta vazia ou desconhecida: as pastas de backend/ são exatamente as combinadas', () => {
    expect(subpastas('backend')).toEqual(PASTAS_BACKEND)
    for (const p of PASTAS_BACKEND) {
      expect(arquivosBackend.filter((a) => a.startsWith(`backend/${p}/`)).length, p).toBeGreaterThan(0)
    }
  })
})

describe('Nomes de arquivo únicos e rotas padronizadas', () => {
  it('nenhum nome de arquivo se repete no backend', () => {
    const porNome = new Map<string, string[]>()
    for (const a of arquivosBackend) {
      const n = path.posix.basename(a)
      porNome.set(n, [...(porNome.get(n) ?? []), a])
    }
    const repetidos = [...porNome.entries()].filter(([, v]) => v.length > 1)
    expect(repetidos).toEqual([])
  })

  it('arquivos que registram rotas HTTP são os rotas_*.ts (mais nucleo/servidor.ts)', () => {
    const re = /\b(?:app|router)\.(?:get|post|put|patch|delete)\(/
    const com = arquivosBackend.filter((a) => a.endsWith('.ts') && re.test(ler(a))).sort()
    const esperado = arquivosBackend
      .filter((a) => path.posix.basename(a).startsWith('rotas_') || a === 'backend/nucleo/servidor.ts')
      .sort()
    expect(com).toEqual(esperado)
  })
})

describe('Núcleo sem dependência das funcionalidades', () => {
  it('imports relativos do núcleo (menos servidor.ts) só apontam para nucleo/ ou compartilhado/', () => {
    const re = /(?:from\s+|import\(\s*|require\(\s*|vi\.mock\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g
    const ruins: string[] = []
    for (const a of arquivosBackend.filter((x) => x.startsWith('backend/nucleo/') && !x.endsWith('/servidor.ts'))) {
      for (const m of ler(a).matchAll(re)) {
        const alvo = path.posix.normalize(path.posix.join(path.posix.dirname(a), m[1]))
        if (!alvo.startsWith('backend/nucleo/') && !alvo.startsWith('compartilhado/')) ruins.push(`${a}: ${m[1]}`)
      }
    }
    expect(ruins).toEqual([])
  })
})

describe('Código do Electron numa pasta só', () => {
  it('app/, scripts/ e build/ não existem na raiz e os caminhos citados existem', () => {
    for (const antiga of ['app', 'scripts', 'build']) expect(existe(antiga), antiga).toBe(false)
    const fontes = ['package.json', 'electron-builder.yml', 'electron.vite.config.ts']
    const re = /\b(?:electron|backend)\/[\w./-]+\.(?:ts|cjs|nsh)\b/g
    const ausentes: string[] = []
    for (const f of fontes) {
      for (const m of ler(f).matchAll(re)) if (!existe(m[0])) ausentes.push(`${f}: ${m[0]}`)
    }
    expect(ausentes).toEqual([])
    const cfg = ler('electron.vite.config.ts')
    for (const entrada of ['electron/main/index.ts', 'electron/api/entrada_api.ts', 'electron/preload/index.ts']) {
      expect(cfg, entrada).toContain(entrada)
    }
    expect(ler('electron-builder.yml')).toContain('electron/instalador')
    expect(subpastas('electron')).toEqual(['api', 'instalador', 'main', 'preload', 'scripts'])
  })
})

describe('Testes espelham as pastas do servidor', () => {
  it('subpastas de testes/backend = pastas de backend, sem arquivo solto', () => {
    expect(subpastas('testes/backend')).toEqual(PASTAS_BACKEND)
    const soltos = fs.readdirSync(path.join(RAIZ, 'testes/backend'), { withFileTypes: true }).filter((e) => e.isFile())
    expect(soltos.map((e) => e.name)).toEqual([])
  })

  it('testes fora de testes/electron não importam electron/', () => {
    const re = /['"](?:\.\.\/)+electron\//
    const ruins = listar('testes')
      .filter((a) => a.endsWith('.test.ts') && !a.startsWith('testes/electron/') && !a.startsWith('testes/estrutura/'))
      .filter((a) => re.test(ler(a)))
    expect(ruins).toEqual([])
  })
})

